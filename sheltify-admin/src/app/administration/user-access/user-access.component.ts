import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { CmsUser } from '@app/services/auth.service';
import { hasPermission, Permission, PERMISSION_LABELS, PERMISSIONS } from '@app/services/permissions';

/** Choice between superadmin and normal user, and the permissions of a normal user. */
@Component({
  selector: 'app-user-access',
  templateUrl: './user-access.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './user-access.component.scss',
})
export class UserAccessComponent {
  idName = input.required<string>();
  role = model.required<CmsUser['Role']>();
  permissions = model.required<Permission[] | null>();

  readonly allPermissions = PERMISSIONS;
  readonly labels = PERMISSION_LABELS;

  has(permission: Permission): boolean {
    return hasPermission({ Role: 'USER', Permissions: this.permissions() }, permission);
  }

  isIncluded(permission: Permission): boolean {
    return permission === 'PATRONS' && this.has('ANIMALS');
  }

  toggle(permission: Permission, active: boolean) {
    const others = (this.permissions() ?? []).filter(p => p !== permission);
    this.permissions.set(active ? [...others, permission] : others);
  }
}
