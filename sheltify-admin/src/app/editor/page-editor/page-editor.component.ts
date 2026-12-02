import { Component, computed, model, output, inject, ChangeDetectionStrategy, signal, DestroyRef } from '@angular/core';
import { CmsRequestService } from '@app/services/cms-request.service';
import { ExplainerComponent } from '@app/ui/explainer/explainer.component';
import { bootstrapBoxArrowUpRight } from '@ng-icons/bootstrap-icons';
import { provideIcons } from '@ng-icons/core';
import { firstValueFrom, Subject } from 'rxjs';
import { CmsArticle } from 'sheltify-lib/article-types';
import { createEmptyArticle } from '@app/cms-types/cms-type.factory';
import { CmsPage } from 'sheltify-lib/cms-types';
import { ArticleEditorComponent } from '@app/editor/article-editor/article-editor.component';
import { CheckboxInputComponent } from '@app/forms/checkbox-input/checkbox-input.component';
import { NumberInputComponent } from '@app/forms/number-input/number-input.component';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { AlertService } from '@app/services/alert.service';
import { AskSaveService } from '@app/services/ask-save.service';
import { PagesService } from '@app/services/pages.service';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { LastEditedComponent } from '@app/ui/last-edited/last-edited.component';
import { ManageEntryButtonsComponent } from '@app/ui/manage-entry-buttons/manage-entry-buttons.component';
import { AuthService } from '@app/services/auth.service';

@Component({
  selector: 'app-page-editor',
  imports: [
    TextInputComponent,
    ArticleEditorComponent,
    CheckboxInputComponent,
    LastEditedComponent,
    NumberInputComponent,
    BtIconComponent,
    ManageEntryButtonsComponent,
    ExplainerComponent,
  ],
  providers: [provideIcons({bootstrapBoxArrowUpRight})],
  templateUrl: './page-editor.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './page-editor.component.scss',
})
export class PageEditorComponent {
  readonly isReadonly = inject(AuthService).isReadonly;
  tenantConfigurationService = inject(TenantConfigurationService);
  private cmsRequestService = inject(CmsRequestService);
  private pagesService = inject(PagesService);
  private alertService = inject(AlertService);
  private askSaveService = inject(AskSaveService);
  updatePath = signal(0);
  page = model.required<CmsPage>();
  saveArticle$ = new Subject<undefined>();
  deleted = output();

  constructor() {
    this.askSaveService.registerSaveHandler(() => this.save(), inject(DestroyRef));
  }

  pageUrl = computed(() => {
    this.updatePath();
    let url = this.tenantConfigurationService.config()?.SiteUrl;
    if (!url) return undefined;
    if (!url.endsWith('/')) url += '/';
    console.log(url + this.page().Path)
    return url + this.page().Path;
  });

  async save(skipArticle: boolean = false): Promise<boolean> {
    try {
      await this.pagesService.savePage(this.page());
    } catch {
      return false;
    }
    if (!skipArticle) {
      this.saveArticle$.next(undefined);
    }
    this.updatePath.update(i => i+1);
    return true;
  }

  async createArticle() {
    const article: CmsArticle = createEmptyArticle();
    const savedArticle = await firstValueFrom(this.cmsRequestService.saveArticle(article));
    this.page()!.ArticleID = savedArticle.ID;
    this.save(true);
  }

  async togglePublished() {
    const savedPage = await this.pagesService.togglePublished(this.page());
    if (!savedPage) return;
    this.page.update(page => {
      page.PublishedAt = savedPage.PublishedAt;
      return structuredClone(page);
    });
  }

  async delete() {
    if (!await this.alertService.confirmDelete(`Seite „${this.page().Path || 'Startseite'}“`)) return;
    await firstValueFrom(this.cmsRequestService.deletePages([this.page()!.ID]));
    this.deleted.emit();
  }
}
