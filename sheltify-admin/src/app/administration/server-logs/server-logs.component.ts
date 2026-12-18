import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { NumberInputComponent } from '@app/forms/number-input/number-input.component';
import { SelectInputComponent } from '@app/forms/select-input/select-input.component';
import { AlertService } from '@app/services/alert.service';
import { CmsLogEntry, CmsRequestService } from '@app/services/cms-request.service';
import { lastValueFrom } from 'rxjs';

const ALL_LEVELS = 'Alle';
/** The backend refuses to delete younger logs. */
const MIN_LOG_RETENTION_DAYS = 30;

@Component({
  selector: 'app-server-logs',
  imports: [SelectInputComponent, NumberInputComponent, DatePipe],
  templateUrl: './server-logs.component.html',
  styleUrl: './server-logs.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServerLogsComponent {
  private cmsRequestService = inject(CmsRequestService);
  private alertService = inject(AlertService);

  readonly levels = [ALL_LEVELS, 'ERROR', 'WARN', 'INFO'];
  readonly limits = ['100', '200', '500', '1000'];

  level = signal<string | undefined>('ERROR');
  limit = signal<string | undefined>('200');
  logs = signal<CmsLogEntry[]>([]);

  readonly minRetentionDays = MIN_LOG_RETENTION_DAYS;
  deleteOlderThanDays = signal<number | undefined>(90);
  private deleteDaysInput = viewChild.required(NumberInputComponent);
  /** The input keeps invalid text out of the model, so the model alone would still hold the last valid value. */
  canDeleteOldLogs = computed(() => this.deleteOlderThanDays() !== undefined && !this.deleteDaysInput().error());

  constructor() {
    this.load();
  }

  async load() {
    const level = this.level() === ALL_LEVELS ? '' : this.level() ?? '';
    this.logs.set(await lastValueFrom(this.cmsRequestService.getLogs(level, Number(this.limit() ?? 200))) ?? []);
  }

  async deleteOldLogs() {
    const days = this.deleteOlderThanDays();
    if (!this.canDeleteOldLogs() || days === undefined) return;
    const answer = await this.alertService.openAlert(
      `Logs älter als ${days} Tage löschen?`,
      'Die Einträge werden endgültig aus der Datenbank entfernt.',
      ['abbrechen', 'löschen'],
    );
    if (answer != 'löschen') return;

    const result = await lastValueFrom(this.cmsRequestService.deleteOldLogs(days));
    this.alertService.openToast(`${result.Deleted} Log-Einträge gelöscht`, '', 'success');
    await this.load();
  }
}
