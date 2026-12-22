import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AuthGuard } from '@app/services/auth-guard.service';
import { patronsFeatureGuard } from '@app/services/patrons-feature.guard';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { of } from 'rxjs';

describe('patronsFeatureGuard', () => {
  const run = (loggedIn: boolean, AnimalFeaturePatrons: boolean) => {
    const getOrLoad = vi.fn(() => of({ AnimalFeaturePatrons }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthGuard, useValue: { canActivate: async () => loggedIn } },
        { provide: TenantConfigurationService, useValue: { getOrLoad } },
      ],
    });
    const result = TestBed.runInInjectionContext(() =>
      patronsFeatureGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));
    return { result, getOrLoad };
  };

  it('allows tenants with the feature', async () => {
    expect(await run(true, true).result).toBe(true);
  });

  it('redirects tenants without the feature to the dashboard', async () => {
    const result = await run(true, false).result;
    expect(result).toBeInstanceOf(UrlTree);
    expect(String(result)).toBe('/');
  });

  it('does not load the configuration without a login', async () => {
    const { result, getOrLoad } = run(false, true);
    expect(await result).toBe(false);
    expect(getOrLoad).not.toHaveBeenCalled();
  });
});
