import { Service, signal, inject, Renderer2, isDevMode } from '@angular/core';
import { distinctUntilChanged, filter, firstValueFrom, map, of, tap } from 'rxjs';
import { AuthService } from '@app/services/auth.service';
import { CmsTenantConfiguration, SpecialArticleSections } from 'sheltify-lib/cms-types';
import { CmsRequestService } from '@app/services/cms-request.service';
import { animalStatusGroups } from 'sheltify-lib/animal-util';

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
    ).subscribe(() => this.reloadConfig());

    /* to avoid reloading the config everytime we modify any data, we copy what the backend does here. This is currently
     only used for visual feedback - once it gets used for anything more critical, this might need to be reevaluated */
    this.cmsRequestService.postPatchOrDeleteCalled$.subscribe(_ => {
      this.needsRebuild.set(true);
    })
  }

  config = signal<CmsTenantConfiguration | undefined>(undefined);

  /** returns tenants siteUrl with / at the end or undefined */
  async siteUrl(): Promise<string | undefined> {
    const siteUrl = (await firstValueFrom(this.getOrLoad()))?.SiteUrl;

    if (siteUrl) {
      return siteUrl.endsWith('/') ? siteUrl : siteUrl + '/';
    }
    return undefined;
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
    const config = await firstValueFrom(this.cmsRequestService.getTenantConfiguration());
    const categories = config.BlogCategories ? config.BlogCategories.split(',') : [];
    if (!categories.includes(category)) {
      categories.push(category);
      await firstValueFrom(this.cmsRequestService.saveTenantConfiguration({...config, BlogCategories: categories.join(',')}));
      await this.reloadConfig();
    }
    return categories;
  }

  async addAllowedFormRecipientsAndSave(mails: string[]): Promise<void> {
    const config = await firstValueFrom(this.cmsRequestService.getTenantConfiguration());
    const recipients = (config.AllowedFormRecipients ?? '').split(',').map(m => m.trim()).filter(m => !!m);
    const known = new Set(recipients.map(m => m.toLowerCase()));
    const added = mails.map(m => m.trim()).filter(m => {
      if (!m || known.has(m.toLowerCase())) return false;
      known.add(m.toLowerCase());
      return true;
    });
    if (added.length === 0) return;
    await firstValueFrom(this.cmsRequestService.saveTenantConfiguration({...config, AllowedFormRecipients: [...recipients, ...added].join(',')}));
    await this.reloadConfig();
  }

  async animalStati(): Promise<string[]> {
    return (await this.animalStatusGroups()).flat();
  }

  async animalStatusGroups(): Promise<string[][]> {
    return animalStatusGroups((await firstValueFrom(this.getOrLoad()))?.AnimalStati);
  }

  async providedArticleThemeUrl(): Promise<string> {
    return await this.siteUrl() + 'provided-article-theme.css';
  }

  private _specialSections?: SpecialArticleSections;

  async providedSpecialSections(): Promise<SpecialArticleSections | undefined> {
    if (this._specialSections) return this._specialSections;

    const url = await this.siteUrl() + 'provided-special-sections.json';
    const response = await fetch(url, {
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
    return str.split(",") ?? [];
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
    if (tenantId) {
      const url = await this.siteUrl() + 'provided-article-theme.css';
      const id = `style-${tenantId}`;
      const elementExists = !!document.getElementById(id);
      if (elementExists || !url) return;
      this.appendStyleLink(renderer, id, url);
      // while developing, theme changes on the website should show up without reloading the admin
      if (isDevMode()) {
        window.addEventListener('focus', () => this.appendStyleLink(renderer, id, url));
      }
    } else {
      console.log("No tenant defined to load style")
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
