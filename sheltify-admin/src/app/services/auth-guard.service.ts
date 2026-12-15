import { Service, inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, GuardResult, RouterStateSnapshot, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { map, lastValueFrom } from 'rxjs';

@Service()
export class AuthGuard implements CanActivate {

  authService = inject(AuthService);
  router = inject(Router);

  async canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Promise<GuardResult> {
      const isLoggedIn = await lastValueFrom(this.authService.reLogin().pipe(map(user => !!user?.ID)));
      if (!isLoggedIn) {
        const queryParams = state.url === "/" ? {} : { returnUrl: state.url };
        return this.router.createUrlTree(["login"], { queryParams });
      }
      return true;

  }
}

@Service()
export class SuperAdminAuthGuard implements CanActivate {

  authService = inject(AuthService);
  router = inject(Router);

  async canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Promise<GuardResult> {
      return await lastValueFrom(this.authService.reLogin().pipe(map(user => user?.Role == 'SUPERADMIN')));
  }
}
