import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { UserAccessComponent } from '@app/administration/user-access/user-access.component';
import { CmsUser } from '@app/services/auth.service';
import { CmsRequestService } from '@app/services/cms-request.service';
import { FinishableDialog } from '@app/services/modal.service';
import { Permission } from '@app/services/permissions';
import { lastValueFrom } from 'rxjs';

/** Saves the permissions of the user and finishes with the saved user. */
@Component({
  selector: 'app-edit-permissions-dialog',
  imports: [UserAccessComponent],
  templateUrl: './edit-permissions-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './edit-permissions-dialog.component.scss',
})
export class EditPermissionsDialogComponent extends FinishableDialog<CmsUser> {
  private cmsRequestService = inject(CmsRequestService);

  private editedUser = signal<CmsUser | undefined>(undefined);
  name = signal('');
  role = signal<CmsUser['Role']>('USER');
  permissions = signal<Permission[] | null>([]);
  saving = signal(false);

  set user(user: CmsUser) {
    this.editedUser.set(user);
    this.name.set(user.Name);
    this.role.set(user.Role);
    this.permissions.set(user.Permissions);
  }

  async save() {
    const user = this.editedUser();
    if (!user || this.saving()) return;
    this.saving.set(true);
    try {
      this.finishWith(await lastValueFrom(this.cmsRequestService.saveUser({
        ...user,
        Role: this.role(),
        Permissions: this.permissions() ?? [],
      })));
    } catch {
      // CmsRequestService shows the error, the dialog stays open
    } finally {
      this.saving.set(false);
    }
  }
}
