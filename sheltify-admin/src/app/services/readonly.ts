import { FactoryProvider, inject, InjectionToken, Signal } from '@angular/core';
import { AuthService } from '@app/services/auth.service';
import { Permission } from '@app/services/permissions';

/** Locks the content inputs. Follows the permission of the current page unless a component provides its own. */
export const IS_READONLY = new InjectionToken<Signal<boolean>>('IS_READONLY', {
  providedIn: 'root',
  factory: () => inject(AuthService).isReadonly,
});

/** For components that edit something else than the page they are opened from, like the media library. */
export function provideReadonlyWithout(permission: Permission): FactoryProvider {
  return {
    provide: IS_READONLY,
    useFactory: () => inject(AuthService).isReadonlyWithout(permission),
  };
}
