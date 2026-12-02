import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FinishableDialog } from '@app/services/modal.service';
import { PagesService } from '@app/services/pages.service';
import { CmsPage } from 'sheltify-lib/cms-types';

export interface PageLink {
  href: string;
  title: string;
}

/** Lists all pages ("Seiten") and finishes with the internal link to the chosen one. */
@Component({
  selector: 'app-page-link-picker-dialog',
  imports: [NgTemplateOutlet],
  templateUrl: './page-link-picker-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './page-link-picker-dialog.component.scss',
  host: {
    // ngx-editor closes its link popup on any mousedown outside of it, also inside this dialog
    '(mousedown)': '$event.stopPropagation()',
  },
})
export class PageLinkPickerDialogComponent extends FinishableDialog<PageLink> {
  private pagesService = inject(PagesService);

  loading = signal(true);
  search = signal('');

  filteredTree = computed(() => {
    const query = this.search().trim().toLowerCase();
    const tree = this.pagesService.pageTree();
    if (!query) return tree;
    const matches = (label: string, page?: CmsPage) =>
      label.toLowerCase().includes(query) || !!page?.Path.toLowerCase().includes(query);

    return tree
      .map(group => matches(group.label, group.page)
        ? group
        : { ...group, children: group.children.filter(child => matches(child.label, child.page)) })
      .filter(group => matches(group.label, group.page) || group.children.length > 0);
  });

  constructor() {
    super();
    this.pagesService.reloadPages().finally(() => this.loading.set(false));
  }

  select(page: CmsPage, label: string) {
    this.finishWith({ href: '/' + page.Path, title: label });
  }
}
