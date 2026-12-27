import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { of } from 'rxjs';
import { AuthGuard, SuperAdminAuthGuard } from './auth-guard.service';
import { AuthService, CmsUser } from './auth.service';

describe('auth guards', () => {
  let user: Partial<CmsUser> | null;
  const route = {} as ActivatedRouteSnapshot;
  const state = { url: '/tiere/1' } as RouterStateSnapshot;

  beforeEach(() => {
    user = null;
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { reLogin: () => of(user) } },
        provideRouter([]),
      ],
    });
  });

  describe('AuthGuard', () => {
    it('allows logged in users', async () => {
      user = { ID: '1' };
      expect(await TestBed.inject(AuthGuard).canActivate(route, state)).toBe(true);
    });

    it('redirects to the login otherwise and remembers the page', async () => {
      const result = await TestBed.inject(AuthGuard).canActivate(route, state);
      expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/login?returnUrl=%2Ftiere%2F1');
    });
  });

  describe('SuperAdminAuthGuard', () => {
    it('allows super admins', async () => {
      user = { ID: '1', Role: 'SUPERADMIN' };
      expect(await TestBed.inject(SuperAdminAuthGuard).canActivate(route, state)).toBe(true);
    });

    it('denies normal users', async () => {
      user = { ID: '1', Role: 'USER', Permissions: ['ORGANISATION'] };
      expect(await TestBed.inject(SuperAdminAuthGuard).canActivate(route, state)).toBe(false);
    });

    it('denies anonymous users', async () => {
      expect(await TestBed.inject(SuperAdminAuthGuard).canActivate(route, state)).toBe(false);
    });
  });
});
