import type { CmsArticle } from '../../sheltify-lib/article-types.ts';
import type { CmsAnimal, CmsImage, CmsTenantConfiguration } from '../../sheltify-lib/cms-types.ts';
import type { ScaledImage } from './image-scaling.ts';

const REQUEST_TIMEOUT_MS = 60_000;

type LoginResponse = { Name: string, TenantID: string, Role: string };

/** Talks to the sheltify backend as a CMS user, like the admin does. */
export class SheltifyClient {
  private cookies = new Map<string, string>();
  private tenantId?: string;
  private animalCache?: { animals: CmsAnimal[], loadedAt: number };

  private readonly baseUrl: string;
  private readonly userName: string;
  private readonly password: string;
  private readonly animalCacheMs: number;

  constructor(baseUrl: string, userName: string, password: string, animalCacheMs = 5 * 60_000) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.userName = userName;
    this.password = password;
    this.animalCacheMs = animalCacheMs;
  }

  async login(): Promise<LoginResponse> {
    const body = new URLSearchParams({ username: this.userName, password: this.password, stayLoggedIn: 'true' });
    const response = await fetch(`${this.baseUrl}/admin/api/login`, { method: 'POST', body, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!response.ok) {
      throw new Error(`Anmeldung bei sheltify fehlgeschlagen (${response.status}): ${await response.text()}`);
    }
    this.cookies.clear();
    for (const cookie of response.headers.getSetCookie()) {
      const [nameValue] = cookie.split(';');
      const separator = nameValue!.indexOf('=');
      this.cookies.set(nameValue!.slice(0, separator).trim(), nameValue!.slice(separator + 1).trim());
    }
    const user = await response.json() as LoginResponse;
    this.tenantId = user.TenantID;
    return user;
  }

  /** All animals of the tenant, unpublished ones included. Cached, `refresh` loads them again. */
  async getAnimals(refresh = false): Promise<CmsAnimal[]> {
    if (!refresh && this.animalCache && Date.now() - this.animalCache.loadedAt < this.animalCacheMs) {
      return this.animalCache.animals;
    }
    const tenant = await this.tenant();
    const response = await this.request(`/api/${encodeURIComponent(tenant)}/animals`);
    const animals = (await response.json() as CmsAnimal[] | null) ?? [];
    this.animalCache = { animals, loadedAt: Date.now() };
    return animals;
  }

  /** Animal kind for new animals: the only one the tenant has configured, otherwise none like in the admin. */
  async defaultAnimalKind(): Promise<string | undefined> {
    const tenant = await this.tenant();
    const response = await this.request(`/api/${encodeURIComponent(tenant)}/configuration`);
    const config = await response.json() as Partial<CmsTenantConfiguration> | null;
    const kinds = (config?.AnimalKinds ?? '').split(',').map(kind => kind.trim()).filter(Boolean);
    return kinds.length === 1 ? kinds[0] : undefined;
  }

  /** Creates or updates the animal. Clears the animal cache, so the next `getAnimals` contains the change. */
  async saveAnimal(animal: Partial<CmsAnimal>): Promise<CmsAnimal> {
    const response = await this.request('/admin/api/animals', {
      method: animal.ID ? 'PATCH' : 'POST',
      body: JSON.stringify(animal),
      headers: { 'Content-Type': 'application/json' },
    });
    this.animalCache = undefined;
    return await response.json() as CmsAnimal;
  }

  async getArticle(id: string): Promise<CmsArticle> {
    const tenant = await this.tenant();
    const response = await this.request(`/api/${encodeURIComponent(tenant)}/article/${encodeURIComponent(id)}`);
    return await response.json() as CmsArticle;
  }

  async saveArticle(article: Partial<CmsArticle>): Promise<CmsArticle> {
    const response = await this.request('/admin/api/article', {
      method: article.ID ? 'PATCH' : 'POST',
      body: JSON.stringify(article),
      headers: { 'Content-Type': 'application/json' },
    });
    return await response.json() as CmsArticle;
  }

  async uploadImage(files: ScaledImage[], fileName: string, title: string, animalId: string, tags: string[]): Promise<CmsImage> {
    const form = new FormData();
    for (const file of files) {
      form.append(file.size, new Blob([new Uint8Array(file.data)], { type: 'image/webp' }), `${file.size}.webp`);
    }
    form.append('FileName', fileName);
    form.append('Title', title);
    form.append('Description', '');
    form.append('FocusX', '0.5');
    form.append('FocusY', '0.5');
    form.append('Tags', tags.join(','));
    form.append('AnimalIDs', animalId);

    const response = await this.request('/admin/api/media/scaled', { method: 'POST', body: form });
    return await response.json() as CmsImage;
  }

  private async tenant(): Promise<string> {
    if (!this.tenantId) {
      await this.login();
    }
    return this.tenantId!;
  }

  /** Sends a request with the session cookies and logs in again once if the session has ended. */
  private async request(path: string, init: RequestInit = {}, isRetry = false): Promise<Response> {
    if (this.cookies.size === 0) {
      await this.login();
    }
    const cookieHeader = [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: { ...init.headers, Cookie: cookieHeader },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.status === 401 && !isRetry) {
      await this.login();
      return this.request(path, init, true);
    }
    if (!response.ok) {
      throw new Error(`${init.method ?? 'GET'} ${path} fehlgeschlagen (${response.status}): ${await response.text()}`);
    }
    return response;
  }
}
