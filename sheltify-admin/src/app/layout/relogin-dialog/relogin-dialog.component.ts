import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AuthService } from '@app/services/auth.service';
import { loginErrorMessage } from '@app/services/login-error';

/** idle: the admin ended the session after inactivity. expired: the backend no longer accepts the session. */
export type SessionEndReason = 'idle' | 'expired';

@Component({
  selector: 'app-relogin-dialog',
  templateUrl: './relogin-dialog.component.html',
  styleUrl: './relogin-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class ReloginDialogComponent {
  private authService = inject(AuthService);
  private dialogRef = inject<DialogRef<boolean>>(DialogRef);

  reason: SessionEndReason = 'expired';
  readonly userName = this.authService.getLoggedInUser()?.Name ?? '';
  readonly timeoutMinutes = Math.round((this.authService.getLoggedInUser()?.SessionTimeout ?? 0) / 60);

  error = signal('');
  busy = signal(false);

  submit(password: string, stayLoggedIn: boolean) {
    if (!password) {
      this.error.set('Bitte das Passwort eingeben.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.authService.login(this.userName, password, stayLoggedIn).subscribe({
      next: () => this.dialogRef.close(true),
      error: (e) => {
        this.busy.set(false);
        this.error.set(loginErrorMessage(e, 'Das Passwort ist falsch.'));
      },
    });
  }

  toLoginPage() {
    this.dialogRef.close(false);
  }
}
