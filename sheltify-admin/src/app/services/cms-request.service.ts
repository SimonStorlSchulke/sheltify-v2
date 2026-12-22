import { Service, inject } from '@angular/core';
import { AnimalsFilter, CmsArticle } from 'sheltify-lib/article-types';
import {
  CmsAnimal,
  CmsBlogEntry,
  CmsFormSubmission,
  CmsHomeFoundEntry,
  CmsImage,
  CmsPage,
  CmsTag,
  CmsTeamMember,
  CmsTenantConfiguration,
} from 'sheltify-lib/cms-types';
import { filterPublishedAndHasArticle, sortByPriorityAndUpdatedAt, sortOrderedAnimalList } from 'sheltify-lib/cms-utils';
import { LoaderService } from '@app/layout/loader/loader.service';
import { AlertService } from '@app/services/alert.service';
import { AuthService, CmsUser } from './auth.service';
import { Permission } from '@app/services/permissions';
import { HttpClient } from '@angular/common/http';
import { Observable, map, timer, tap, OperatorFunction, lastValueFrom, Subject, firstValueFrom, defer } from 'rxjs';

/** The backend answers errors with plain text, which HttpClient fails to parse as JSON. */
function errorMessage(e: any): string {
  const body = e?.error;
  const text = typeof body === 'string' ? body : body?.text ?? body?.message;
  if (typeof text === 'string' && text.trim() !== '') return text.trim();
  return e?.status ? `Anfrage fehlgeschlagen (${e.status} ${e.statusText ?? ''})`.trim() : 'Anfrage fehlgeschlagen';
}

export type CmsLogEntry = {
  ID: number;
  CreatedAt: string;
  Level: string;
  Operation: string;
  Path: string;
  Message: string;
  Tenant: string;
  HashedUser: string;
}

export type CmsFileUsage = {
  Bytes: number;
  Files: number;
}

export type CmsStorageUsage = {
  Uploads: {
    Tenant: CmsFileUsage;
    Total: CmsFileUsage;
    Unassigned: CmsFileUsage;
  };
  DatabaseBytes: number;
  LargestTables: { Name: string; Bytes: number }[] | null;
}

export type CollectionResult<T> = {
  results: T[] | null,
}

@Service()
export class CmsRequestService {
  static readonly adminApiUrl = '/admin/api/';
  static readonly publicApiUrl = '/api/';

  private authService = inject(AuthService);
  private httpClient = inject(HttpClient);
  private alertService = inject(AlertService);
  private loaderService = inject(LoaderService);

  postPatchOrDeleteCalled$ = new Subject<string>();


  private options(contentType = 'application/json', raw = false) {
    return {
      raw,
      timeout: 10000,
      headers: {
        'Content-Type': contentType,
        Authorization: `Bearer ${this.authService.bearer}`,
      },
      withCredentials: true,
    };
  }

  getTeamMembers(): Observable<CmsTeamMember[]> {
    return this.get<CmsTeamMember[]>(`${this.publicTenantsUrl}/teammembers`);
  }

  getTeamMember(id: string): Observable<CmsTeamMember> {
    return this.get<CmsTeamMember>(`${this.publicTenantsUrl}/teammembers/` + id);
  }

  saveTeamMember(user: CmsTeamMember): Observable<CmsTeamMember> {
    return this.postOrPatch<CmsTeamMember>('teammembers', user);
  }

  saveUser(user: CmsUser): Observable<CmsUser> {
    return this.patch<CmsUser>('users', user);
  }

  changePassword(userId: string, newPassword: string): Observable<string> {
    const formData = new FormData();

    formData.append('password', newPassword);
    formData.append('userid', userId);

    return this.httpClient.patch<string>(
      `${CmsRequestService.adminApiUrl}change-password`,
      formData,
      {
        timeout: 10000,
        headers: {
          Authorization: `Bearer ${this.authService.bearer}`,
        },
        withCredentials: true,
      }
    );
  }

  deleteUser(userId: string): Observable<string> {
    return this.delete<string>('users/' + userId);
  }

  deleteTeamMember(ids: string[]): Observable<void> {
    return this.delete(`teammembers?ids=${ids.join(',')}`)
  }

  getPaginatedBlogEntries(pageSize: number, pageIndex: number, category: string): Observable<CmsBlogEntry[]> {
    return this.get<CmsBlogEntry[]>(`${this.publicTenantsUrl}/blogs/by-pagination?pageSize=${pageSize}&pageIndex=${pageIndex}&category=${category}`);
  }

  getBlogEntry(id: string): Observable<CmsBlogEntry> {
    return this.get<CmsBlogEntry>(`${this.publicTenantsUrl}/blogs/` + id);
  }

  saveBlogEntry(user: CmsBlogEntry): Observable<CmsBlogEntry> {
    return this.postOrPatch<CmsBlogEntry>('blogs', user);
  }

  deleteBlogEntries(ids: string[]) {
    return this.delete(`blogs?ids=${ids.join(',')}`)
  }

  getHomeFoundEntries(): Observable<CmsHomeFoundEntry[]> {
    return this.get<CmsHomeFoundEntry[]>(`${this.publicTenantsUrl}/home-found-entries`);
  }

  getHomeFoundEntry(id: string): Observable<CmsHomeFoundEntry> {
    return this.get<CmsHomeFoundEntry>(`${this.publicTenantsUrl}/home-found-entries/` + id);
  }

  saveHomeFoundEntry(user: CmsHomeFoundEntry): Observable<CmsHomeFoundEntry> {
    return this.postOrPatch<CmsHomeFoundEntry>('home-found-entries', user);
  }

  deleteHomeFoundEntries(ids: string[]): Observable<void> {
    return this.delete(`home-found-entries?ids=${ids.join(',')}`)
  }

  getPages(): Observable<CmsPage[]> {
    return this.get<CmsPage[]>(`${this.publicTenantsUrl}/pages`).pipe(
      map(response => sortByPriorityAndUpdatedAt(response)))
  }

  getPageByPath(path: string): Observable<CmsPage> {
    return this.get<CmsPage>(`${this.publicTenantsUrl}/page-by-path?path=${encodeURIComponent(path)}`);
  }

  savePage(page: CmsPage): Observable<CmsPage> {
    return this.postOrPatch('pages', page);
  }

  deletePages(ids: string[]) {
    return this.delete(`pages?ids=${ids.join(',')}`)
  }


  getTenantConfiguration(): Observable<CmsTenantConfiguration> {
    return this.get<CmsTenantConfiguration>(`${CmsRequestService.adminApiUrl}configuration`);
  }

  saveTenantConfiguration(config: CmsTenantConfiguration): Observable<CmsTenantConfiguration> {
    return this.patch<CmsTenantConfiguration>('configuration', config);
  }

  addBlogCategory(category: string): Observable<CmsTenantConfiguration> {
    return this.post<CmsTenantConfiguration>('configuration/blog-categories', { Category: category });
  }

  addAllowedFormRecipients(mails: string[]): Observable<CmsTenantConfiguration> {
    return this.post<CmsTenantConfiguration>('configuration/form-recipients', { Mails: mails });
  }

  getAnimals(): Observable<CollectionResult<CmsAnimal>> {
    return this.get<CmsAnimal[]>(`${this.publicTenantsUrl}/animals`).pipe(
      map(response => ({
          results: sortByPriorityAndUpdatedAt(response),
        })
      ));
  }

  getPublishedAnimals() {
    return this.getAnimals().pipe(map(animals => animals
      .results?.filter(animal => animal.PublishedAt?.Valid && !!animal.ArticleID && animal.ArticleID != 'NoArticle')));
  }

  getLastModifiedAnimals(amount: number): Observable<CmsAnimal[]> {
    return this.get<CmsAnimal[]>(`${this.publicTenantsUrl}/animals/last-modified?amount=${amount}`);
  }

  getAnimalsByArticleId(articleId: string): Observable<CollectionResult<CmsAnimal>> {
    return this.get<CmsAnimal[]>(`${this.publicTenantsUrl}/animals/by-article/${articleId}`).pipe(map(response => ({
      results: response,
    })));
  }

  getAnimal(id: string): Observable<CmsAnimal> {
    return this.get<CmsAnimal>(`${this.publicTenantsUrl}/animals/${id}`)
  }

  getFilteredAnimals(filter: AnimalsFilter): Observable<CmsAnimal[]> {
    const url = `${this.publicTenantsUrl}/animals/filtered`;
    return this.httpClient.post<CmsAnimal[]>(url, filter, this.options())
      .pipe(this.handleRequest(url))
      .pipe(map(animals => sortOrderedAnimalList(filter, filterPublishedAndHasArticle(animals))));
  }

  /** Most recently updated articles first. maxArticles limits the result to the animals of that many articles, 0 or undefined returns all. */
  getAnimalUpdates(days: number, maxArticles?: number): Observable<CmsAnimal[]> {
    return this.get<CmsAnimal[]>(`${this.publicTenantsUrl}/animals/updates/${days}?max=${maxArticles ?? 0}`);
  }

  saveAnimal(animal: CmsAnimal, updateModificationDate = true): Observable<CmsAnimal> {
    return this.postOrPatch(`animals`, animal, updateModificationDate);
  }

  deleteAnimals(ids: string[]) {
    return this.delete<CmsAnimal>(`animals?ids=${ids.join(',')}`)
  }

  createTag(tag: Omit<CmsTag, "ID">): Observable<CmsTag> {
    return this.post<CmsTag>(`tags`, tag)
  }

  getTags() {
    return this.get<CmsTag[]>(`${this.publicTenantsUrl}/tags`)
  }

  updateTagColor(id: string, color: string): Observable<CmsTag> {
    return this.patch<CmsTag>(`tags/` + id, { Color: color })
  }

  deleteTag(id: string): Observable<void> {
    return this.delete(`tags/` + id)
  }

  getMediaByIds(ids: string[], tenantId: string): Observable<CmsImage[]> {
    const url = `${this.publicTenantsUrl}/media/by-ids`;
    return this.httpClient.post<CmsImage[] | null>(url, { IDs: ids }, this.options())
      .pipe(this.handleRequest(url), map(media => media ?? []));
  }

  getMediaByTags(tags: string[], tenantId: string): Observable<CmsImage[]> {
    return this.get<CmsImage[]>(`${this.publicTenantsUrl}/media-by-tags?tags=` + tags.join(','));
  }

  /** Media files that are used nowhere: neither linked to an entry nor shown in an article or home found entry */
  async getUnusedMediaFiles(): Promise<CmsImage[]> {
    return await firstValueFrom(this.get<CmsImage[]>(`${CmsRequestService.adminApiUrl}media/unused`)) ?? [];
  }

  getMediaByAnimalIDs(animalIds: string[]): Observable<CmsImage[]> {
    return this.get<CmsImage[]>(`${this.publicTenantsUrl}/media-by-animals?animalIds=` + animalIds.join(','));
  }

  getArticles() {
    return this.get<CmsArticle[]>(`${this.publicTenantsUrl}/articles`)
  }

  getArticle(id: string) {
    return this.get<CmsArticle>(`${this.publicTenantsUrl}/article/${id}`)
  }

  deleteArticles(ids: string[]) {
    return this.delete(`article?ids=${ids.join(',')}`)
  }

  saveArticle( article: CmsArticle) {
    return this.postOrPatch<CmsArticle>(`article`, article);
  }

  async updateMedia(image: CmsImage, silent = false): Promise<CmsImage> {
    return lastValueFrom(this.patch<CmsImage>(`media`, image, true, silent));
  }

  async bulkUpdateMediaTags(mediaIds: string[], addTagIds: string[], removeTagIds: string[]): Promise<CmsImage[]> {
    return lastValueFrom(this.patch<CmsImage[]>(`media/tags`, {
      MediaIDs: mediaIds,
      AddTagIDs: addTagIds,
      RemoveTagIDs: removeTagIds,
    }));
  }

  triggerBuild() {
    return this.httpClient.get(CmsRequestService.adminApiUrl + 'trigger-build', {
      timeout: 100000,
      responseType: 'text',
      headers: {
        Authorization: `Bearer ${this.authService.bearer}`,
      },
      withCredentials: true,
    });
  }

  readSubmittedForm(id: string) {
    return this.post<CmsFormSubmission[]>(`forms/read/${id}`, {});
  }

  getRecentSubmittedForms() {
    return this.httpClient.get<CmsFormSubmission[]>(CmsRequestService.adminApiUrl + 'forms/recent', this.options());
  }

  getSubmittedForms() {
    return this.httpClient.get<CmsFormSubmission[]>(CmsRequestService.adminApiUrl + 'forms/submitted', this.options());
  }

  getSubmittedForm(id: string) {
    return this.httpClient.get<CmsFormSubmission>(CmsRequestService.adminApiUrl + 'forms/submitted/' + id, this.options());
  }

  deleteSubmittedForms(ids: string[]): Observable<void> {
    return this.delete(`forms/submitted?ids=${ids.join(',')}`)
  }

  getTenants(): Observable<CmsTenantConfiguration[]> {
    return this.get<CmsTenantConfiguration[]>(`${CmsRequestService.adminApiUrl}tenants`);
  }

  createTenant(id: string, name: string, siteUrl: string): Observable<CmsTenantConfiguration> {
    const url = `${CmsRequestService.adminApiUrl}create-tenant`;
    const body = new URLSearchParams({ ID: id, Name: name, SiteUrl: siteUrl }).toString();
    return this.httpClient.post<CmsTenantConfiguration>(url, body, this.options('application/x-www-form-urlencoded'))
      .pipe(this.handleRequest(url, 'Erstellen erfolgreich'));
  }

  getLogs(level: string, limit: number): Observable<CmsLogEntry[]> {
    const params = new URLSearchParams({ level, limit: String(limit) }).toString();
    return this.get<CmsLogEntry[]>(`${CmsRequestService.adminApiUrl}logs?${params}`);
  }

  /** Deletes for good all log entries older than the given number of days, at least 30. */
  deleteOldLogs(olderThanDays: number): Observable<{ Deleted: number }> {
    const url = `${CmsRequestService.adminApiUrl}logs?olderThanDays=${olderThanDays}`;
    return this.httpClient.delete<{ Deleted: number }>(url, this.options()).pipe(this.handleRequest(url));
  }

  getStorageUsage(): Observable<CmsStorageUsage> {
    return this.get<CmsStorageUsage>(`${CmsRequestService.adminApiUrl}storage`);
  }

  getUsers(): Observable<CmsUser[]> {
    return this.get<CmsUser[]>(`${CmsRequestService.adminApiUrl}users`);
  }

  createUser(
    tenant: string,
    username: string,
    password: string,
    email: string,
    role: CmsUser['Role'],
    permissions: Permission[],
  ): Observable<CmsUser> {
    const formData = new FormData();

    formData.append('tenant', tenant);
    formData.append('username', username);
    formData.append('password', password);
    formData.append('email', email);
    formData.append('role', role);
    formData.append('permissions', permissions.join(','));

    const url = `${CmsRequestService.adminApiUrl}create-user`;
    return this.httpClient.post<CmsUser>(
      url,
      formData,
      {
        timeout: 10000,
        headers: {
          Authorization: `Bearer ${this.authService.bearer}`,
        },
        withCredentials: true,
      }
    ).pipe(this.handleRequest(url, 'Erstellen erfolgreich'));
  }

  uploadScaledImage(files: { size: string; blob: Blob; }[], fileName: string, commaSeparatedTags: string, commaSeparatedAnimalIds: string) {
    const url = CmsRequestService.adminApiUrl + 'media/scaled';
    const data = new FormData();

    for (const file of files) {
      data.append(file.size, file.blob);
    }

    data.append('FocusX', "0.5");
    data.append('FileName', fileName);
    data.append('Title', fileName.replace(/\.[^/.]+$/, ""));
    data.append('FocusY', "0.5");
    data.append('Description', "");
    data.append('Tags', commaSeparatedTags);
    data.append('AnimalIDs', commaSeparatedAnimalIds);

    const options = {
      headers: {
        Authorization: `Bearer ${this.authService.bearer}`,
      },
      withCredentials: true,
    }

    return this.httpClient.post<CmsImage>(url, data, options)
      .pipe(this.handleRequest(url));
  }

  replaceScaledImage(files: { size: string; blob: Blob; }[], imageId: string, fileName?: string): Observable<CmsImage> {
    const url = CmsRequestService.adminApiUrl + `media/replace-scaled/${imageId}`;
    const data = new FormData();

    for (const file of files) {
      data.append(file.size, file.blob);
    }
    if (fileName) {
      data.append('FileName', fileName);
    }

    const options = {
      headers: {
        Authorization: `Bearer ${this.authService.bearer}`,
      },
      withCredentials: true,
    }

    return this.httpClient.post<CmsImage>(url, data, options)
      .pipe(this.handleRequest(url));
  }

  uploadFile(file: Blob, fileName: string, commaSeparatedTags: string, commaSeparatedAnimalIds: string) {
    const url = CmsRequestService.adminApiUrl + 'files';
    const data = new FormData();

    data.append('File', file);
    data.append('FileName', fileName);
    data.append('Title', fileName.replace(/\.[^/.]+$/, ""));
    data.append('Description', "");
    data.append('Tags', commaSeparatedTags);
    data.append('AnimalIDs', commaSeparatedAnimalIds);

    const options = {
      headers: {
        Authorization: `Bearer ${this.authService.bearer}`,
      },
      withCredentials: true,
    }

    return this.httpClient.post<CmsImage>(url, data, options)
      .pipe(this.handleRequest(url));
  }

  deleteImages(ids: string[]): Observable<void> {
    return this.delete(`media?ids=${ids.join(',')}`);
  }

  get<T>(path: string): Observable<T> {
    return this.httpClient.get<T>(path, this.options())
      .pipe(this.handleRequest(path));
  }

  private delete<T>(path: string): Observable<T> {
    const url = CmsRequestService.adminApiUrl + path;
    return this.httpClient.delete<T>(url, this.options())
      .pipe(this.handleRequest(url, 'Löschen erfolgreich'), tap(() => this.postPatchOrDeleteCalled$.next(path)));
  }

  post<T>(path: string, body: any) {
    const url = CmsRequestService.adminApiUrl + path;
    if (body.ID) body.ID = undefined;
    return this.httpClient.post<T>(url, body, this.options())
      .pipe(this.handleRequest(url, 'Erstellen erfolgreich'), tap(() => this.postPatchOrDeleteCalled$.next(path)));
  }

  /** A silent patch shows neither loader nor success toast, only errors. */
  patch<T>(path: string, body: any, updateModificationDate = true, silent = false) {
    const url = `${CmsRequestService.adminApiUrl}${path}?updateModificationDate=${updateModificationDate}`;
    return this.httpClient.patch<T>(url, body, this.options())
      .pipe(this.handleRequest(url, silent ? '' : 'Speichern erfolgreich', !silent), tap(() => this.postPatchOrDeleteCalled$.next(path)));
  }

  /** uses PATCH if data has ID, else PATCH */
  postOrPatch<T>(path: string, data: { ID?: number | string }, updateModificationDate = true): Observable<T> {
    if (data.ID && data.ID != '') {
      return this.patch<T>(path, data, updateModificationDate);
    } else {
      return this.post<T>(path, data);
    }
  }

  private get publicTenantsUrl() {
    return CmsRequestService.publicApiUrl + this.authService.getTenantID();
  }

  private handleRequest<T>(
    url: string,
    message: string = "",
    showLoader = true,
  ): OperatorFunction<T, T> {
    const loadTimerMs = 300;
    const loaderText = (new URL(url, window.location.origin).pathname);
    // defer: start the loader timer per subscription, not when the observable is built
    return (source: Observable<T>): Observable<T> => defer(() => {
      let loaderShown = false;
      const timerSub = timer(loadTimerMs)
        .subscribe({
          next: () => {
            if (!showLoader) return;
            loaderShown = true;
            this.loaderService.setLoading(loaderText);
          },
        });

      return source.pipe(
        tap({
          next: () => {
              if (message != "") {
                this.alertService.openToast(message, new URL(url, window.location.origin).pathname, 'success')
              }
          },
          error: (e) => {
            console.log(e.error);
            this.alertService.openToast(errorMessage(e).replaceAll('\n', '<br>'), "Fehler", 'error');
          },
          finalize: () => {
            timerSub.unsubscribe();
            if (loaderShown) this.loaderService.unsetLoading(loaderText);
          },
        })
      );
    });
  }
}

