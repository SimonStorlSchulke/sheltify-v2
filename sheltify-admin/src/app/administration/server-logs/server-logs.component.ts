import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { SelectInputComponent } from '@app/forms/select-input/select-input.component';
import { CmsLogEntry, CmsRequestService } from '@app/services/cms-request.service';
import { lastValueFrom } from 'rxjs';

const ALL_LEVELS = 'Alle';

@Component({
  selector: 'app-server-logs',
  imports: [SelectInputComponent, DatePipe],
  templateUrl: './server-logs.component.html',
  styleUrl: './server-logs.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServerLogsComponent {
  private cmsRequestService = inject(CmsRequestService);

  readonly levels = [ALL_LEVELS, 'ERROR', 'WARN', 'INFO'];
  readonly limits = ['100', '200', '500', '1000'];

  level = signal<string | undefined>('ERROR');
  limit = signal<string | undefined>('200');
  logs = signal<CmsLogEntry[]>([]);

  constructor() {
    this.load();
  }

  async load() {
    const level = this.level() === ALL_LEVELS ? '' : this.level() ?? '';
    this.logs.set(await lastValueFrom(this.cmsRequestService.getLogs(level, Number(this.limit() ?? 200))) ?? []);
  }
}
