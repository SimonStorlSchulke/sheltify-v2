import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { CreateUserDialogComponent } from '@app/administration/create-user-dialog/create-user-dialog.component';
import { ServerLogsComponent } from '@app/administration/server-logs/server-logs.component';
import { USER_ROLES } from '@app/administration/user-roles';
import { SelectInputComponent } from '@app/forms/select-input/select-input.component';
import { TextInputModalComponent } from '@app/forms/text-input-modal/text-input-modal.component';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { AlertService } from '@app/services/alert.service';
import { CmsUser } from '@app/services/auth.service';
import { CmsRequestService } from '@app/services/cms-request.service';
import { ModalService } from '@app/services/modal.service';
import { lastValueFrom } from 'rxjs';
import { CmsTenantConfiguration } from 'sheltify-lib/cms-types';

@Component({
  selector: 'app-administration',
  imports: [
    TextInputComponent,
    SelectInputComponent,
    ServerLogsComponent,
  ],
  templateUrl: './administration.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './administration.component.scss',
})
export class AdministrationComponent {
  private alertService = inject(AlertService);
  private modalService = inject(ModalService);
  private cmsRequestService = inject(CmsRequestService);

  readonly roles = USER_ROLES;

  users = signal<CmsUser[]>([]);
  tenants = signal<CmsTenantConfiguration[]>([]);

  constructor() {
    this.loadUsers();
    this.loadTenants();
  }

  async loadUsers() {
    this.users.set(await lastValueFrom(this.cmsRequestService.getUsers()));
  }

  async loadTenants() {
    this.tenants.set(await lastValueFrom(this.cmsRequestService.getTenants()));
  }

  async createTenant(): Promise<CmsTenantConfiguration | undefined> {
    const id = await this.modalService.openFinishable(TextInputModalComponent, {label: 'Tenant ID (nur Kleinbuchstaben a-z)'});
    if (!id) return undefined;
    if (!/^[a-z]+$/.test(id)) {
      this.alertService.openToast('Die Tenant ID darf nur aus Kleinbuchstaben (a-z) bestehen.', 'Fehler', 'error');
      return undefined;
    }
    const name = await this.modalService.openFinishable(TextInputModalComponent, {label: 'Name'});
    if (!name) return undefined;
    const siteUrl = await this.modalService.openFinishable(TextInputModalComponent, {label: 'Site URL'});
    if (!siteUrl) return undefined;

    const created = await lastValueFrom(this.cmsRequestService.createTenant(id, name, siteUrl));
    await this.loadTenants();
    return created;
  }

  async createUser() {
    const created = await this.modalService.openFinishable(CreateUserDialogComponent, {tenants: this.tenants()});
    if (created) this.users.update(users => [...users, created]);
  }

  async save(user: CmsUser) {
    await lastValueFrom(this.cmsRequestService.saveUser(user));
  }

  async changePassword(userId: string) {
    const newPassword = await this.modalService.openFinishable(TextInputModalComponent, {label: 'Neues Passwort'});
    if(!newPassword) return;
    await lastValueFrom(this.cmsRequestService.changePassword(userId, newPassword));
  }

  async deleteUser(userId: string, name: string) {
    if (await this.alertService.confirmDelete(`Nutzer „${name}“`)) {
      await lastValueFrom(this.cmsRequestService.deleteUser(userId));
    }
  }
}
