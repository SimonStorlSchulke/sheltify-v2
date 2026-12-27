import { Service, computed, signal, inject, Renderer2, isDevMode } from '@angular/core';
import { distinctUntilChanged, filter, firstValueFrom, map, of, tap } from 'rxjs';
import { AuthService } from '@app/services/auth.service';
import { CmsTenantConfiguration, SpecialArticleSections } from 'sheltify-lib/cms-types';
import { CmsRequestService } from '@app/services/cms-request.service';
import { animalStatusGroups } from 'sheltify-lib/animal-util';

/** Admin api paths that change nothing the website shows, same as `pathsWithoutRebuild` in the backend. */
const pathsWithoutRebuild = ['forms/', 'users'];

function withTrailingSlash(url: string | undefined): string | undefined {
  return url && !url.endsWith('/') ? url + '/' : url || undefined;
}

@Service()
export class TenantConfigurationService {
  private cmsRequestService = inject(CmsRequestService);
  private authService = inject(AuthService);


  needsRebuild = signal(false);

  constructor() {
    this.authService.user$.pipe(
      map(user => user?.ID),
      distinctUntilChanged(),
      filter(userId => !!userId),
    ).subscribe(() => {
      this._specialSections = undefined;
      this.reloadConfig();
    });

    // Follows SetNeedsRebuild in the backend, so the config doesn't have to be reloaded after every change.
    // Only used for visual feedback.
    this.cmsRequestService.postPatchOrDeleteCalled$
      .pipe(filter(path => !pathsWithoutRebuild.some(prefix => path.startsWith(prefix))))
      .subscribe(() => this.needsRebuild.set(true));
  }

  config = signal<CmsTenantConfiguration | undefined>(undefined);

  /** Address of the website, always with / at the end. Undefined until the configuration is loaded, or if it has none. */
  readonly siteUrl = computed(() => withTrailingSlash(this.config()?.SiteUrl));

  private async loadSiteUrl(): Promise<string | undefined> {
    return withTrailingSlash((await firstValueFrom(this.getOrLoad()))?.SiteUrl);
  }

  async animalKinds(): Promise<string[]> {
    return this.stringValueToArray('AnimalKinds');
  }

  async useDefaultAnimalKind(): Promise<string | undefined> {
    const animalKinds = await this.stringValueToArray('AnimalKinds');
    return animalKinds.length == 1 ? animalKinds[0] : undefined;
  }

  async blogCategories(): Promise<string[]> {
    return this.stringValueToArray('BlogCategories');
  }

  async addBlogCategoryAndSave(category: string): Promise<string[]> {
    await firstValueFrom(this.cmsRequestService.addBlogCategory(category));
    await this.reloadConfig();
    return this.blogCategories();
  }

  async addAllowedFormRecipientsAndSave(mails: string[]): Promise<void> {
    const config = await firstValueFrom(this.cmsRequestService.getTenantConfiguration());
    const known = new Set((config.AllowedFormRecipients ?? '').split(',').map(m => m.trim().toLowerCase()));
    const added = mails.map(m => m.trim()).filter(m => {
      if (!m || known.has(m.toLowerCase())) return false;
      known.add(m.toLowerCase());
      return true;
    });
    if (added.length === 0) return;
    await firstValueFrom(this.cmsRequestService.addAllowedFormRecipients(added));
    await this.reloadConfig();
  }

  async animalStati(): Promise<string[]> {
    return (await this.animalStatusGroups()).flat();
  }

  async animalStatusGroups(): Promise<string[][]> {
    return animalStatusGroups((await firstValueFrom(this.getOrLoad()))?.AnimalStati);
  }

  private _specialSections?: SpecialArticleSections;

  async providedSpecialSections(): Promise<SpecialArticleSections | undefined> {
    if (this._specialSections) return this._specialSections;

    const siteUrl = await this.loadSiteUrl();
    if (!siteUrl) return undefined;
    const response = await fetch(siteUrl + 'provided-special-sections.json', {
      cache: 'no-cache',
      headers: {
        Authorization:
          "Basic " + btoa(`snhg:bulgarien`),
      },
    });

    if (!response.ok) {
      if (response.status === 404) return undefined;
      throw new Error(`Failed to load special sections: ${response.status} ${response.statusText}`);
    }

    this._specialSections = await response.json() as SpecialArticleSections;
    return this._specialSections;
  }

  private async stringValueToArray(key: keyof CmsTenantConfiguration): Promise<string[]> {
    const config = await firstValueFrom(this.getOrLoad());
    if (!config) return [];
    const str = config[key] as string;
    if (!str) return [];
    return str.split(",").map(value => value.trim()).filter(value => value);
  }

  getOrLoad() {
    if (this.config()) {
      return of(this.config());
    }
    return this.cmsRequestService.getTenantConfiguration()
      .pipe(tap(config => this.config.set(config)));
  }


  async loadTenantStyle(renderer: Renderer2) {
    const tenantId = (await firstValueFrom(this.getOrLoad()))?.TenantID;
    const siteUrl = await this.loadSiteUrl();
    if (!tenantId || !siteUrl) return;

    const url = siteUrl + 'provided-article-theme.css';
    const id = `style-${tenantId}`;
    if (document.getElementById(id)) return;
    this.appendStyleLink(renderer, id, url);
    // while developing, theme changes on the website should show up without reloading the admin
    if (isDevMode()) {
      window.addEventListener('focus', () => this.appendStyleLink(renderer, id, url));
    }
  }

  /** Replaces the old link only once the new stylesheet has loaded, so the preview never flashes unstyled. */
  private appendStyleLink(renderer: Renderer2, id: string, url: string) {
    const previous = document.getElementById(id);
    const link: HTMLLinkElement = renderer.createElement('link');
    link.type = 'text/css';
    link.rel = 'stylesheet';
    link.href = `${url}?v=${Date.now()}`;
    link.onload = () => {
      previous?.remove();
      link.id = id;
    };
    renderer.appendChild(document.head, link);
  }

  async reloadConfig() {
    const config = await firstValueFrom(this.cmsRequestService.getTenantConfiguration());
    this.config.set(config);
    this.needsRebuild.set(config.NeedsRebuild);
  }
}
