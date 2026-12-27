import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { CmsTenantConfiguration } from 'sheltify-lib/cms-types';
import { AuthService } from './auth.service';
import { CmsRequestService } from './cms-request.service';
import { TenantConfigurationService } from './tenant-configuration.service';

describe('TenantConfigurationService', () => {
  let postPatchOrDeleteCalled$: Subject<string>;

  function create(config: Partial<CmsTenantConfiguration>) {
    postPatchOrDeleteCalled$ = new Subject<string>();
    TestBed.configureTestingModule({
      providers: [{
        provide: CmsRequestService,
        useValue: {
          getTenantConfiguration: () => of({ NeedsRebuild: false, ...config }),
          postPatchOrDeleteCalled$,
        },
      }, {
        provide: AuthService,
        useValue: { user$: of({ ID: 'user' }) },
      }],
    });
    return TestBed.inject(TenantConfigurationService);
  }

  it('provides the site url with exactly one trailing slash', async () => {
    const service = create({ SiteUrl: 'https://example.org' });
    await service.reloadConfig();
    expect(service.siteUrl()).toBe('https://example.org/');

    service.config.update(config => ({ ...config!, SiteUrl: 'https://example.org/' }));
    expect(service.siteUrl()).toBe('https://example.org/');
  });

  it('has no site url without one in the configuration', async () => {
    const service = create({ SiteUrl: '' });
    await service.reloadConfig();
    expect(service.siteUrl()).toBeUndefined();
  });

  it('splits comma separated values', async () => {
    const service = create({ AnimalKinds: 'Hund,Katze', AnimalStati: '' });
    expect(await service.animalKinds()).toEqual(['Hund', 'Katze']);
    expect(await service.animalStati()).toEqual([]);
  });

  it('groups mutually exclusive animal stati', async () => {
    const service = create({ AnimalStati: 'Notfall,In Spaichingen| In Rumänien,' });
    expect(await service.animalStatusGroups()).toEqual([['Notfall'], ['In Spaichingen', 'In Rumänien']]);
    expect(await service.animalStati()).toEqual(['Notfall', 'In Spaichingen', 'In Rumänien']);
  });

  it('uses the only animal kind as default', async () => {
    expect(await create({ AnimalKinds: 'Hund' }).useDefaultAnimalKind()).toBe('Hund');
  });

  it('has no default animal kind when there are several', async () => {
    expect(await create({ AnimalKinds: 'Hund,Katze' }).useDefaultAnimalKind()).toBeUndefined();
  });

  it('needs a rebuild after data was modified', () => {
    const service = create({});
    expect(service.needsRebuild()).toBe(false);
    postPatchOrDeleteCalled$.next('animals');
    expect(service.needsRebuild()).toBe(true);
  });

  it('needs no rebuild after changes the website does not show', () => {
    const service = create({});
    postPatchOrDeleteCalled$.next('forms/read/1');
    postPatchOrDeleteCalled$.next('users');
    expect(service.needsRebuild()).toBe(false);
  });
});
