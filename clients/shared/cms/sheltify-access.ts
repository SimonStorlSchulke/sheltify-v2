import type { SeoData } from '@shared/types/seo-data';
import { animalsByArticleId, hasAnimalArticlePage } from 'sheltify-lib/animal-util.ts';
import { type AnimalsFilter, type CmsArticle } from 'sheltify-lib/article-types.ts';
import { type CmsAnimal, type CmsBlogEntry, type CmsHomeFoundEntry, type CmsImage, type CmsPage, type CmsTenantConfiguration } from 'sheltify-lib/cms-types';
import { animalArticleSegment, decodeBlogTitle, encodeBlogTitle } from 'sheltify-lib/url-slug';
import { filterPublished, filterPublishedAndHasArticle, sortByPriorityAndPublishedAt, sortByPriorityAndUpdatedAt, sortOrderedAnimalList } from 'sheltify-lib/cms-utils.ts';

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
    return `${this.apiBaseUrl}forms/submit`;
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
      const animalNames = animalArticleSegment(animals);

      return {
        params: {
          animalKind: animals[0].AnimalKind ?? defaultAnimalKind,
          animalNames: animalNames,
        },
        props: {
          animals: sortByPriorityAndUpdatedAt([...animals]),
        },
      }
    })

    return paths;
  }

  async getStaticPathsBlogs() {
    const blogEntries = filterPublished(await this.getBlogEntries());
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
    return this.get<CmsPage>(`page-by-path?path=${encodeURIComponent(path)}`)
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

  async getMediaFilesByIds(ids: string[]): Promise<CmsImage[]> {
    if (!ids.length) return [];
    return (await this.post<CmsImage[] | null>('media/by-ids', { IDs: ids })) ?? [];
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
    const animals = filterPublishedAndHasArticle(await this.post<CmsAnimal[]>('animals/filtered', filter));

    return sortOrderedAnimalList(filter, animals);
  }

  async getAnimalUpdates(days: number): Promise<CmsAnimal[]> {
    const animals = await this.get<CmsAnimal[]>(`animals/updates/${days}`)
    return sortByPriorityAndUpdatedAt(filterPublishedAndHasArticle(animals));
  }

  async getBlogEntries(categories: string[] = []): Promise<CmsBlogEntry[]> {
    return await this.get<CmsBlogEntry[]>('blogs');
  }

  async getPaginatedBlogEntries(pageSize: number, pageIndex: number, category: string): Promise<CmsBlogEntry[]> {
    const blogEntries = await this.get<CmsBlogEntry[]>(`blogs/by-pagination?pageSize=${pageSize}&pageIndex=${pageIndex}&category=${category}`);
    return sortByPriorityAndPublishedAt(filterPublished(blogEntries));
  }

  async getBlogEntrybyTitle(title: string): Promise<CmsBlogEntry> {
    return await this.get<CmsBlogEntry>(`blogs/by-title?title=${encodeURIComponent(title)}`);
  }

  async getHomeFoundEntries(): Promise<CmsHomeFoundEntry[]> {
    return await this.get<CmsHomeFoundEntry[]>(`home-found-entries`);
  }

  animalById(id: number): Promise<CmsAnimal> {
    return this.get<CmsAnimal>(`animals/${id}`);
  }

  async getSortedByPriorityAndUpdatedAt<T extends { Priority: number; UpdatedAt?: string | Date | null }>(path: string) {
    const result = await this.get<T[]>(path);
    return sortByPriorityAndUpdatedAt(result);
  }

  private cache = new Map<string, unknown>();
  private isDev = import.meta.env.ENVIRONMENT === 'dev';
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

  async post<T>(path: string, body: unknown) {
    const bodyJson = JSON.stringify(body);
    const cacheKey = `POST ${path} ${bodyJson}`;
    if (this.cache.has(cacheKey)) return this.cache.get(cacheKey) as T;
    const res = await fetch(this.apiBaseUrl + path, {
      method: 'POST',
      headers: this.headers,
      body: bodyJson,
    });
    if (!res.ok) {
      console.trace(`Failed to fetch ${path}: ${res.status} ${res.statusText}`)
      throw new Error(`Failed to fetch ${path}: ${res.status} ${res.statusText}`);
    }
    const data = await res.json();
    if (!this.isDev) {
      this.cache.set(cacheKey, data)
    }
    return data as T;
  }

  encodeTitle(title: string) {
    return encodeBlogTitle(title);
  }

  decodeTitle(slug: string) {
    return decodeBlogTitle(slug);
  }
}

export const cms = new SheltifyAccess(import.meta.env.TENANT);
