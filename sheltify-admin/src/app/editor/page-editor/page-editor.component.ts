import { Component, computed, model, output, inject, ChangeDetectionStrategy, signal, DestroyRef, viewChild } from '@angular/core';
import { CmsRequestService } from '@app/services/cms-request.service';
import { ExplainerComponent } from '@app/ui/explainer/explainer.component';
import { bootstrapBoxArrowUpRight } from '@ng-icons/bootstrap-icons';
import { provideIcons } from '@ng-icons/core';
import { firstValueFrom } from 'rxjs';
import { CmsArticle } from 'sheltify-lib/article-types';
import { createEmptyArticle } from '@app/cms-types/cms-type.factory';
import { CmsPage } from 'sheltify-lib/cms-types';
import { ArticleEditorComponent } from '@app/editor/article-editor/article-editor.component';
import { CheckboxInputComponent } from '@app/forms/checkbox-input/checkbox-input.component';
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
  private articleEditor = viewChild(ArticleEditorComponent);
  deleted = output();

  constructor() {
    this.askSaveService.registerSaveHandler(() => this.save(), inject(DestroyRef));
  }

  pageUrl = computed(() => {
    this.updatePath();
    const url = this.tenantConfigurationService.siteUrl();
    if (!url) return undefined;
    return url + this.page().Path;
  });

  /** The article editor is captured up front, a navigation may swap it while the page is saved. */
  async save(): Promise<boolean> {
    const articleEditor = this.articleEditor();
    try {
      await this.pagesService.savePage(this.page());
      await articleEditor?.save();
    } catch {
      return false;
    }
    this.updatePath.update(i => i+1);
    return true;
  }

  async createArticle() {
    const article: CmsArticle = createEmptyArticle();
    const savedArticle = await firstValueFrom(this.cmsRequestService.saveArticle(article));
    this.page().ArticleID = savedArticle.ID;
    await this.save();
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
    await firstValueFrom(this.cmsRequestService.deletePages([this.page().ID]));
    this.askSaveService.clean();
    this.deleted.emit();
  }
}
