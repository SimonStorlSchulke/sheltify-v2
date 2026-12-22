import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, CUSTOM_ELEMENTS_SCHEMA, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { AlertService } from '@app/services/alert.service';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '@app/services/auth.service';
import { CmsRequestService } from '@app/services/cms-request.service';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { UserMenuComponent } from './user-menu/user-menu.component';
import { LeftSidebarLayoutService } from '@app/layout/left-sidebar-layout/left-sidebar-layout.component';
import { RouterLink, RouterLinkActive, Router } from '@angular/router';

@Component({
  selector: 'app-sidebar',
  imports: [
    UserMenuComponent,
    RouterLink,
    RouterLinkActive,
    DatePipe,
    BtIconComponent,
  ],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class SidebarComponent {
  private authService = inject(AuthService);
  readonly canBuild = this.authService.hasAnyPermission;
  private cmsRequestService = inject(CmsRequestService);
  private alertService = inject(AlertService);

  router = inject(Router);
  leftSidebarLayout = inject(LeftSidebarLayoutService);
  tenantConfigurationService = inject(TenantConfigurationService);
  isSuperAdmin = this.authService.isSuperAdmin;
  building = signal(false);

  async triggerBuild() {
    if (this.building()) return;
    this.building.set(true);
    const startedAt = new Date();
    try {
      await firstValueFrom(this.cmsRequestService.triggerBuild());
      await this.tenantConfigurationService.reloadConfig();
      this.alertService.openToast('Seite erfolgreich gebaut');
    } catch (error) {
      console.error('Build fehlgeschlagen', error);
      this.building.set(false);
      this.tenantConfigurationService.reloadConfig().catch(() => {});
      await this.showBuildError(error, startedAt);
    } finally {
      this.building.set(false);
    }
  }

  private async showBuildError(error: unknown, startedAt: Date) {
    const buildError = parseBuildError(error);
    const isConflict = error instanceof HttpErrorResponse && error.status === 409;
    const isNoResponse = error instanceof HttpErrorResponse && error.status === 0;

    let message = buildError?.Message ?? 'Beim Bauen der Seite ist ein unerwarteter Fehler aufgetreten.';
    if (isNoResponse) {
      message = 'Der Server hat nicht (rechtzeitig) geantwortet. Möglicherweise läuft der Build noch weiter – bitte in ein paar Minuten prüfen, ob die Seite aktualisiert wurde.';
    }
    if (!isConflict) {
      message += '\n\nBitte melde dich beim Administrator und schicke die Details unten mit (Button „Details kopieren“).';
    }

    const user = this.authService.userSignal();
    const lines = [
      `Zeitpunkt: ${startedAt.toLocaleString('de-DE')} (Dauer: ${Math.round((Date.now() - startedAt.getTime()) / 1000)} s)`,
      `Organisation: ${this.tenantConfigurationService.config()?.Name ?? '?'} (${user?.TenantID ?? '?'})`,
      `Benutzer: ${user ? `${user.Name} <${user.Email}>, ${user.Role}` : '?'}`,
      `Admin-Seite: ${location.href}`,
      `Browser: ${navigator.userAgent}`,
    ];
    if (error instanceof HttpErrorResponse) {
      lines.push(`HTTP: ${error.status} ${error.statusText} (${error.url ?? ''})`);
    }
    if (buildError) {
      lines.push(`Schritt: ${buildError.Step}`);
      if (buildError.Error) lines.push(`Fehler: ${buildError.Error}`);
      if (buildError.Output) lines.push('', 'Build-Ausgabe:', buildError.Output);
    } else {
      lines.push(`Fehler: ${describeError(error)}`);
    }

    await this.alertService.openErrorWithDetails(
      isConflict ? 'Build läuft bereits' : 'Seite konnte nicht gebaut werden',
      message,
      lines.join('\n'),
    );
  }
}

type BuildError = { Message: string, Step: string, Error: string, Output: string };

function parseBuildError(error: unknown): BuildError | undefined {
  if (!(error instanceof HttpErrorResponse) || typeof error.error !== 'string') return undefined;
  try {
    const parsed = JSON.parse(error.error);
    return typeof parsed?.Message === 'string' ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function describeError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (typeof error.error === 'string' && error.error) return error.error;
    if (error.error instanceof ProgressEvent) return `Netzwerkfehler (${error.error.type})`;
    return error.message;
  }
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}
