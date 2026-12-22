import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthGuard } from '@app/services/auth-guard.service';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { firstValueFrom } from 'rxjs';

/** Includes the login check, because guards of a route run in parallel and the configuration needs a login. */
export const patronsFeatureGuard: CanActivateFn = async (route, state) => {
  const authGuard = inject(AuthGuard);
  const tenantConfigurationService = inject(TenantConfigurationService);
  const router = inject(Router);

  const loginResult = await authGuard.canActivate(route, state);
  if (loginResult !== true) return loginResult;

  const config = await firstValueFrom(tenantConfigurationService.getOrLoad());
  return !!config?.AnimalFeaturePatrons || router.createUrlTree(['']);
};
