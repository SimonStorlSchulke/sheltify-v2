import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { inject, NgZone, Service, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ReloginDialogComponent, SessionEndReason } from '@app/layout/relogin-dialog/relogin-dialog.component';
import { AuthService, CmsUser } from './auth.service';

type SessionMessage =
  | { type: 'login', user: CmsUser }
  | { type: 'logout' }
  | { type: 'expired' };

/** Last user activity in any tab, so one idle tab doesn't end the session another tab is used in */
const ACTIVITY_KEY = 'sheltify.lastActivity';
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'];
const ACTIVITY_WRITE_INTERVAL_MS = 10_000;
const CHECK_INTERVAL_MS = 15_000;
/** The backend extends the session at most once a minute, so pinging more often gains nothing. */
const KEEPALIVE_INTERVAL_MS = 60_000;

/**
 * Ends sessions that aren't kept logged in after the inactivity the backend allows, and asks for the password
 * again when the session has ended, without leaving the page.
 */
@Service()
export class SessionService {
  private authService = inject(AuthService);
  private dialog = inject(Dialog);
  private router = inject(Router);
  private zone = inject(NgZone);
  private channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('sheltify-session');

  readonly reloginOpen = signal(false);
  private relogin: Promise<boolean> | null = null;
  private dialogRef: DialogRef<boolean, ReloginDialogComponent> | null = null;

  private localActivity = 0;
  private activityWrittenAt = 0;
  private lastServerContact = 0;
  private stopTracking: (() => void) | null = null;

  constructor() {
    this.authService.user$.subscribe(user => this.track(user));
    this.authService.events$.subscribe(event => this.channel?.postMessage(event satisfies SessionMessage));
    if (this.channel) {
      this.channel.onmessage = (message: MessageEvent<SessionMessage>) => this.zone.run(() => this.onMessage(message.data));
    }
  }

  /** Whether a request that failed for lack of a session can be retried after a relogin */
  canRelogin() {
    return !!this.authService.getLoggedInUser();
  }

  noteServerContact() {
    this.lastServerContact = Date.now();
  }

  /** Opens the relogin dialog once for all requests waiting for it. Resolves to whether the user logged in again. */
  requestRelogin(reason: SessionEndReason): Promise<boolean> {
    this.relogin ??= this.zone.run(() => this.openReloginDialog(reason))
      .finally(() => this.relogin = null);
    return this.relogin;
  }

  private async openReloginDialog(reason: SessionEndReason): Promise<boolean> {
    this.reloginOpen.set(true);
    const dialogRef = this.dialog.open<boolean, unknown, ReloginDialogComponent>(ReloginDialogComponent, {
      panelClass: 'modal-alert',
      disableClose: true,
    });
    dialogRef.componentInstance!.reason = reason;
    this.dialogRef = dialogRef;

    const loggedIn = await new Promise<boolean>(resolve => dialogRef.closed.subscribe(result => resolve(!!result)));
    this.dialogRef = null;
    this.reloginOpen.set(false);

    if (!loggedIn) {
      await this.goToLogin();
    }
    return loggedIn;
  }

  private async goToLogin() {
    const returnUrl = this.router.url;
    const queryParams = returnUrl === '/' || returnUrl.startsWith('/login') ? {} : { returnUrl };
    if (await this.router.navigate(['login'], { queryParams })) {
      this.authService.setUser(null);
    }
  }

  private onMessage(message: SessionMessage) {
    switch (message.type) {
      case 'login':
        this.authService.setUser(message.user);
        this.markActivity();
        this.dialogRef?.close(true);
        break;
      case 'logout':
        if (this.dialogRef) {
          this.dialogRef.close(false);
        } else if (this.authService.getLoggedInUser()) {
          this.goToLogin();
        }
        break;
      case 'expired':
        if (this.authService.getLoggedInUser()) {
          this.requestRelogin('idle');
        }
        break;
    }
  }

  private track(user: CmsUser | null) {
    this.stopTracking?.();
    this.stopTracking = null;
    if (!user?.SessionTimeout) return;

    const timeoutMs = user.SessionTimeout * 1000;
    this.markActivity();
    this.noteServerContact();

    this.zone.runOutsideAngular(() => {
      const onActivity = () => this.markActivity();
      const onVisibilityChange = () => {
        if (document.visibilityState === 'visible') this.check(timeoutMs);
      };
      ACTIVITY_EVENTS.forEach(event => window.addEventListener(event, onActivity, { passive: true, capture: true }));
      document.addEventListener('visibilitychange', onVisibilityChange);
      const interval = setInterval(() => this.check(timeoutMs), CHECK_INTERVAL_MS);

      this.stopTracking = () => {
        ACTIVITY_EVENTS.forEach(event => window.removeEventListener(event, onActivity, { capture: true }));
        document.removeEventListener('visibilitychange', onVisibilityChange);
        clearInterval(interval);
      };
    });
  }

  private markActivity() {
    const now = Date.now();
    this.localActivity = now;
    if (now - this.activityWrittenAt >= ACTIVITY_WRITE_INTERVAL_MS) {
      this.activityWrittenAt = now;
      localStorage.setItem(ACTIVITY_KEY, String(now));
    }
  }

  private lastActivity() {
    return Math.max(this.localActivity, Number(localStorage.getItem(ACTIVITY_KEY)) || 0);
  }

  private check(timeoutMs: number) {
    if (this.reloginOpen()) return;

    const now = Date.now();
    if (now - this.lastActivity() >= timeoutMs) {
      this.zone.run(() => this.endIdleSession());
      return;
    }

    if (this.localActivity > this.lastServerContact && now - this.lastServerContact >= KEEPALIVE_INTERVAL_MS) {
      this.noteServerContact();
      this.authService.keepAlive().subscribe({
        error: (error: unknown) => {
          if (error instanceof HttpErrorResponse && error.status === 401) {
            this.zone.run(() => this.requestRelogin('expired'));
          }
        },
      });
    }
  }

  private endIdleSession() {
    this.channel?.postMessage({ type: 'expired' } satisfies SessionMessage);
    this.authService.endSession();
    this.requestRelogin('idle');
  }
}
