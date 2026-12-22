import { Component, inject, signal } from '@angular/core';
import { CmsRequestService, CmsStorageUsage } from '@app/services/cms-request.service';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { formatBytes } from '../dashboard-stats';

@Component({
  selector: 'app-storage-usage',
  imports: [BtIconComponent],
  templateUrl: './storage-usage.component.html',
  styleUrl: './storage-usage.component.scss',
})
export class StorageUsageComponent {
  private cmsRequestService = inject(CmsRequestService);

  readonly usage = signal<CmsStorageUsage | undefined>(undefined);
  readonly loading = signal(false);
  readonly formatBytes = formatBytes;

  load() {
    this.loading.set(true);
    this.cmsRequestService.getStorageUsage().subscribe({
      next: usage => {
        this.usage.set(usage);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
