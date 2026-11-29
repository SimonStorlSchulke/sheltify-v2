import type { SeoData } from '@shared/types/seo-data';
import { animalsByArticleId, hasAnimalArticlePage } from 'sheltify-lib/animal-util.ts';
import { type AnimalsFilter, type CmsArticle } from 'sheltify-lib/article-types.ts';
import { type CmsAnimal, type CmsBlogEntry, type CmsHomeFoundEntry, type CmsImage, type CmsPage, type CmsTenantConfiguration } from 'sheltify-lib/cms-types';
import { filterPublishedAndHasArticle, sortByPriorityAndUpdatedAt, sortOrderedAnimalList } from 'sheltify-lib/cms-utils.ts';

const isProd =
  (import.meta as any).env?.ENVIRONMENT === 'production' ||
  (typeof window !== 'undefined' &&
    !window.location.origin.startsWith('http://localhost'));

export const config = {
  uploadsUrl: isProd
    ? 'https://editor.sheltify.de/api/uploads/'
    : 'http://localhost:3000/api/uploads/',

  staticUrl: isProd
    ? 'https://editor.sheltify.de/api/static/'
    : 'http://localhost:3000/api/static/',
};

export class SheltifyAccess {

  constructor(private tenant: string) { }

  private readonly headers = {
    "Content-Type": "application/json",
  };

  uploadsUrl = config.uploadsUrl;
  staticUrl = config.staticUrl;

  get apiBaseUrl() {
    return (isProd ? 'https://editor.sheltify.de/api/' : 'http://localhost:3000/api/') + this.tenant + '/';
  }
  
  get formSubmitUrl() {
    return `http://localhost:3000/forms/${this.tenant}/submit`;
  }

  async getPages(): Promise<CmsPage[]> {
    return this.getSortedByPriorityAndUpdatedAt<CmsPage>('pages');
  }

  async getStaticPathsPages() {
    return (await this.getPages())
      .filter(page => page.PublishedAt?.Valid && page.ArticleID)
      .map(page => ({
        params: { path: page.Path }
      }));
  }

  async getStaticPathsAnimals() {
    const animals = await this.getPublishedAnimals();
    animals.sort((a, b) => a.ID.localeCompare(b.ID));

    const animalsByArticle = animalsByArticleId(animals);

    const defaultAnimalKind = (await this.tenantConfig).DefaultAnimalKind;

    const paths = Object.values(animalsByArticle).filter(hasAnimalArticlePage).map(animals => {
      const animalNames = animals.map(animal => animal.Name).join('-');

      return {
        params: {
          animalKind: animals[0].AnimalKind ?? defaultAnimalKind,
          animalNames: animalNames,
        }
      }
    })

    return paths;
  }

  async getStaticPathsBlogs() {
    const blogEntries = await this.getBlogEntries();
    blogEntries.sort((a, b) => a.ID.localeCompare(b.ID));

    return blogEntries.map(entry => {
      return {
        params: {
          title: this.encodeTitle(entry.Title),
        },
      }
    })
  }

  async getPageByPath(path: string): Promise<CmsPage> {
    return this.get<CmsPage>(`page-by-path?path=${path}`)
  }

  async getSeoByPath(path: string): Promise<SeoData> {
    const page = await this.getPageByPath(path);
    const pathParts = path.split('/');
    const title = pathParts[pathParts.length - 1];

    return {
      title,
      description: page.Description,
    }
  }

  async getArticle(id: string): Promise<CmsArticle> {
    return this.get<CmsArticle>(`article/${id}`)
  }

  get tenantConfig(): Promise<CmsTenantConfiguration> {
    return this.get<CmsTenantConfiguration>('configuration');
  }

  getMediaFilesByIds(ids: string[]): Promise<CmsImage[]> {
    return this.get<CmsImage[]>('media?ids=' + ids.join(','));
  }

  get animals(): Promise<CmsAnimal[]> {
    return this.getSortedByPriorityAndUpdatedAt<CmsAnimal>('animals')
  }

  async getPublishedAnimals(): Promise<CmsAnimal[]> {
    const allAnimals = await this.getSortedByPriorityAndUpdatedAt<CmsAnimal>('animals');

    const animals = allAnimals.filter(animal => {
      return !!animal.AnimalKind && !!animal.Name && !!animal.ArticleID && !!animal.PublishedAt?.Valid;
    })

    return animals;
  }

  async getFilteredAnimals(filter: AnimalsFilter): Promise<CmsAnimal[]> {
    let query = ``;

    if (filter.AnimalKind) query += `animalKind=${filter.AnimalKind}&`;
    if (filter.MaxNumber) query += `maxNumber=${filter.MaxNumber}&`;
    if (filter.StatusInclude?.length) query += `statusInclude=${encodeURIComponent(filter.StatusInclude.join(';'))}&`;
    if (filter.StatusExclude?.length) query += `statusExclude=${encodeURIComponent(filter.StatusExclude.join(';'))}&`;
    if (filter.HomeFoundStatusExclude?.length) query += `homeFoundStatusExclude=${filter.HomeFoundStatusExclude.join(';')}&`;
    if (filter.AgeRange[0]) query += `ageMin=${filter.AgeRange[0]}&`;
    if (filter.AgeRange[1]) query += `ageMax=${filter.AgeRange[1]}&`;
    if (filter.SizeRange[0]) query += `sizeMin=${filter.SizeRange[0]}&`;
    if (filter.SizeRange[1]) query += `sizeMax=${filter.SizeRange[1]}&`;
    if (filter.Gender != 'both') query += `gender=${filter.Gender}&`;
    if (filter.Names != 'both') query += `names=${filter.Names}&`;

    const animals = filterPublishedAndHasArticle(await this.get<CmsAnimal[]>(`animals/filtered?${query}`));

    return sortOrderedAnimalList(filter, animals);
  }

  // TODO - use separate endpoint
  async getAnimalsByNames(animalNames: string): Promise<CmsAnimal[]> {
    return this.getFilteredAnimals({
      AnimalKind: undefined,
      MaxNumber: undefined,
      AgeRange: [undefined, undefined],
      SizeRange: [undefined, undefined],
      StatusInclude: [],
      StatusExclude: [],
      AnimalIdsFront: [],
      AnimalIdsBack: [],
      Gender: "both",
      InGermany: undefined,
      Names: animalNames,
    })
  }

  async getAnimalUpdates(days: number): Promise<CmsAnimal[]> {
    const animals = await this.get<CmsAnimal[]>(`animals/updates/${days}`)
    return sortByPriorityAndUpdatedAt(filterPublishedAndHasArticle(animals));
  }

  async getBlogEntries(categories: string[] = []): Promise<CmsBlogEntry[]> {
    return await this.get<CmsBlogEntry[]>('blogs');
  }

  async getPaginatedBlogEntries(pageSize: number, pageIndex: number, category: string): Promise<CmsBlogEntry[]> {
    return await this.get<CmsBlogEntry[]>(`blogs/by-pagination?pageSize=${pageSize}&pageIndex=${pageIndex}&category=${category}`);
  }

  async getBlogEntrybyTitle(title: string): Promise<CmsBlogEntry> {
    return await this.get<CmsBlogEntry>(`blogs/by-title?title=${title}`);
  }

  async getHomeFoundEntries(): Promise<CmsHomeFoundEntry[]> {
    return await this.get<CmsHomeFoundEntry[]>(`home-found-entries`);
  }

  animalById(id: number): Promise<CmsAnimal> {
    return this.get<CmsAnimal>(`animals/${id}`)
  }

  async getSortedByPriorityAndUpdatedAt<T extends { Priority: number; UpdatedAt?: string | Date | null }>(path: string) {
    const result = await this.get<T[]>(path);
    return sortByPriorityAndUpdatedAt(result);
  }

  private cache = new Map<string, unknown>();
  private isDev = import.meta.env.MY_ENV === 'dev';
  async get<T>(path: string) {
    if (this.cache.has(path)) return this.cache.get(path) as T;
    const res = await fetch(this.apiBaseUrl + path, {
      headers: this.headers,
    });
    if (!res.ok) {
      console.trace(`Failed to fetch ${path}: ${res.status} ${res.statusText}`)
      throw new Error(`Failed to fetch ${path}: ${res.status} ${res.statusText}`);
    }
    const data = await res.json();
    if (!this.isDev) {
      this.cache.set(path, data)
    }
    return data as T;
  }

  encodeTitle(title: string) {
    return title
      .replace(/~/g, "~t")
      .replace(/\?/g, "~q")
      .replace(/\//g, "~s")
      .replace(/%/g, "~p")
      .replace(/\s+/g, "-");
  }

  decodeTitle(slug: string) {
    return slug
      .replace(/-/g, " ")
      .replace(/~p/g, "%")
      .replace(/~s/g, "/")
      .replace(/~q/g, "?")
      .replace(/~t/g, "~");
  }
}

export const cms = new SheltifyAccess(import.meta.env.TENANT);
