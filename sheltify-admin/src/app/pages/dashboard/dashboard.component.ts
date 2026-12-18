import { AsyncPipe } from '@angular/common';
import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { AttentionListComponent } from '@app/pages/dashboard/attention-list/attention-list.component';
import { RecentFormsComponent } from '@app/pages/dashboard/recent-forms/recent-forms.component';
import { RecentlyEditedComponent } from '@app/pages/dashboard/recently-edited/recently-edited.component';
import { StorageUsageComponent } from '@app/pages/dashboard/storage-usage/storage-usage.component';
import { AnimalService } from '@app/services/animal.service';
import { AuthService } from '@app/services/auth.service';
import { BlogService } from '@app/services/blog.service';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';

@Component({
  selector: 'app-dashboard',
  imports: [
    AsyncPipe,
    AttentionListComponent,
    BtIconComponent,
    RecentlyEditedComponent,
    RecentFormsComponent,
    StorageUsageComponent,
  ],
  templateUrl: './dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent {
  tenantConfigurationService = inject(TenantConfigurationService);
  authService = inject(AuthService);

  readonly siteUrl = computed(() => this.tenantConfigurationService.config()?.SiteUrl || undefined);

  constructor() {
    // these services are singletons and might hold stale data from an earlier visit
    inject(AnimalService).reloadAnimals();
    inject(BlogService).reloadBlogs();
  }
}

