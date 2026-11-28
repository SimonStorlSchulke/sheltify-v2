import { Service, signal, inject, Renderer2 } from '@angular/core';
import { firstValueFrom, of, tap } from 'rxjs';
import { CmsTenantConfiguration, SpecialArticleSections } from 'sheltify-lib/cms-types';
import { CmsRequestService } from '@app/services/cms-request.service';

@Service()
export class TenantConfigurationService {
  private cmsRequestService = inject(CmsRequestService);


  needsRebuild = signal(false);

  constructor() {
    this.reloadConfig();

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

  /** Adds a blog category to the tenant configuration and saves it right away. */
  async addBlogCategory(category: string): Promise<string[]> {
    const config = await firstValueFrom(this.cmsRequestService.getTenantConfiguration());
    const categories = config.BlogCategories ? config.BlogCategories.split(',') : [];
    if (!categories.includes(category)) {
      categories.push(category);
      await firstValueFrom(this.cmsRequestService.saveTenantConfiguration({...config, BlogCategories: categories.join(',')}));
      await this.reloadConfig();
    }
    return categories;
  }

  async animalStati(): Promise<string[]> {
    return this.stringValueToArray('AnimalStati');
  }

  async providedArticleThemeUrl(): Promise<string> {
    return await this.siteUrl() + 'provided-article-theme.css';
  }

  private _specialSections?: SpecialArticleSections;

  async providedSpecialSections(): Promise<SpecialArticleSections | undefined> {
    if (this._specialSections) return this._specialSections;

    const url = await this.siteUrl() + 'provided-special-sections.json';
    const response = await fetch(url, {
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
      const link = document.createElement("link");
      link.id = id;
      link.href = url;
      link.type = "text/css";
      link.rel = "stylesheet";
      renderer.appendChild(document.head, link);
    } else {
      console.log("No tenant defined to load style")
    }
  }

  async reloadConfig() {
    const config = await firstValueFrom(this.cmsRequestService.getTenantConfiguration());
    this.config.set(config);
    this.needsRebuild.set(config.NeedsRebuild);
  }
}
