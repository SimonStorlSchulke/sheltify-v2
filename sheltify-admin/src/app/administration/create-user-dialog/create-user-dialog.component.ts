import { Component, ChangeDetectionStrategy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UserAccessComponent } from '@app/administration/user-access/user-access.component';
import { SelectInputComponent } from '@app/forms/select-input/select-input.component';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { CmsUser } from '@app/services/auth.service';
import { CmsRequestService } from '@app/services/cms-request.service';
import { FinishableDialog } from '@app/services/modal.service';
import { Permission } from '@app/services/permissions';
import { lastValueFrom } from 'rxjs';
import { CmsTenantConfiguration } from 'sheltify-lib/cms-types';

@Component({
  selector: 'app-create-user-dialog',
  imports: [FormsModule, SelectInputComponent, TextInputComponent, UserAccessComponent],
  templateUrl: './create-user-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './create-user-dialog.component.scss',
})
export class CreateUserDialogComponent extends FinishableDialog<CmsUser> {
  private cmsRequestService = inject(CmsRequestService);

  private tenantConfigs = signal<CmsTenantConfiguration[]>([]);
  tenantIds = computed(() => this.tenantConfigs().map(tenant => tenant.TenantID ?? ''));
  tenantLabels = computed(() => Object.fromEntries(
    this.tenantConfigs().map(tenant => [tenant.TenantID, `${tenant.Name} (${tenant.TenantID})`])
  ));

  tenant = signal<string | undefined>('');
  role = signal<CmsUser['Role']>('USER');
  permissions = signal<Permission[] | null>([]);
  username = signal<string | undefined>('');
  email = signal<string | undefined>('');
  password = signal<string | undefined>('');

  error = signal<string | undefined>(undefined);
  saving = signal(false);

  set tenants(tenants: CmsTenantConfiguration[]) {
    this.tenantConfigs.set(tenants);
    if (tenants.length === 1) this.tenant.set(tenants[0].TenantID);
  }

  async submit() {
    if (this.saving()) return;

    const tenant = this.tenant() ?? '';
    const username = this.username()?.trim() ?? '';
    const email = this.email()?.trim() ?? '';
    const password = this.password() ?? '';

    this.error.set(this.validate(tenant, username, email, password));
    if (this.error()) return;

    this.saving.set(true);
    try {
      this.finishWith(await lastValueFrom(this.cmsRequestService.createUser(tenant, username, password, email, this.role(), this.permissions() ?? [])));
    } catch {
      // CmsRequestService shows the error, the dialog stays open so the entries can be corrected
    } finally {
      this.saving.set(false);
    }
  }

  private validate(tenant: string, username: string, email: string, password: string): string | undefined {
    if (!tenant) return 'Bitte einen Tenant auswählen.';
    if (username.length < 3) return 'Der Benutzername muss mindestens 3 Zeichen lang sein.';
    if (!/^\S+@\S+$/.test(email)) return 'Bitte eine gültige E-Mail-Adresse eingeben.';
    if (password.length < 8) return 'Das Passwort muss mindestens 8 Zeichen lang sein.';
    return undefined;
  }
}
