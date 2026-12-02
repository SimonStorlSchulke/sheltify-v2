import { Service, signal, inject, computed } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CmsPage, SqlNullTimeNow, togglePublishedAt } from 'sheltify-lib/cms-types';
import { CmsRequestService } from '@app/services/cms-request.service';

export interface PageGroup {
  /** first part of the path, '' for the start page */
  category: string;
  label: string;
  /** missing if there is no page for the group itself (e.g. only "Hunde/Hündinnen", but no "Hunde") */
  page?: CmsPage;
  children: { label: string, page: CmsPage }[];
}

@Service()
export class PagesService {
  private readonly cmsRequestService = inject(CmsRequestService);

  pages = signal<CmsPage[]>([]);

  /**
   * Pages grouped like the site header (sheltify-lib createPageStructure): "Hunde/Hündinnen" is
   * listed below "Hunde". Groups keep the order of their first page.
   */
  pageTree = computed(() => {
    const groups = new Map<string, PageGroup>();
    for (const page of this.pages()) {
      const [category, ...rest] = page.Path.split('/');
      if (!groups.has(category)) {
        groups.set(category, { category, label: category || 'Startseite', children: [] });
      }
      const group = groups.get(category)!;
      if (rest.length === 0) {
        group.page = page;
      } else {
        group.children.push({ label: rest.join('/'), page });
      }
    }
    return [...groups.values()];
  });

  async reloadPages() {
    const pages = await firstValueFrom(this.cmsRequestService.getPages());
    this.pages.set(pages ?? []);
  }

  /**
   * Saves the order of the given page tree by rewriting the priorities of all pages.
   * Returns the pages whose priority changed.
   */
  async savePageOrder(groups: PageGroup[]): Promise<CmsPage[]> {
    const ordered = groups.flatMap(group => [
      ...(group.page ? [group.page] : []),
      ...group.children.map(child => child.page),
    ]);
    const changed = ordered
      .map((page, index) => ({ page, priority: (ordered.length - index) * 10 }))
      .filter(({ page, priority }) => page.Priority !== priority)
      .map(({ page, priority }) => ({ ...page, Priority: priority }));

    this.pages.set(ordered.map(page => changed.find(c => c.ID === page.ID) ?? page));
    try {
      await Promise.all(changed.map(page => firstValueFrom(this.cmsRequestService.savePage(page))));
    } finally {
      await this.reloadPages();
    }
    return changed;
  }

  async savePage(page: CmsPage) {
    const savedPage = await firstValueFrom(this.cmsRequestService.savePage(page));
    if (savedPage) {
      this.reloadPages();
      page.LastModifiedBy = savedPage.LastModifiedBy;
      page.UpdatedAt = savedPage.UpdatedAt;
    }
  }

  createTitleFromPath(path: string) {
    const pathSegments = path.split('/');
    return pathSegments[pathSegments.length - 1]
      .replace('-', ' ')
      .replace(
        /\w\S*/g,
        text => text.charAt(0).toUpperCase() + text.substring(1).toLowerCase()
      );
  }

  async togglePublished(page: CmsPage) {
    const pageToSave = structuredClone(page);
    togglePublishedAt(pageToSave);
    const savedPage = await firstValueFrom(this.cmsRequestService.savePage(pageToSave));
    if (savedPage) this.reloadPages();
    return savedPage;
  }
}

