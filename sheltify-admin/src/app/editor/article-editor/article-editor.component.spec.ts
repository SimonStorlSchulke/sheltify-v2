import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';
import { createEmptyArticle } from '@app/cms-types/cms-type.factory';
import { SectionRendererComponent } from '@app/section-renderer/section-renderer.component';
import { AlertService } from '@app/services/alert.service';
import { AskSaveService } from '@app/services/ask-save.service';
import { AuthService } from '@app/services/auth.service';
import { CmsRequestService } from '@app/services/cms-request.service';
import { ModalService } from '@app/services/modal.service';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { ArticleEditorComponent } from './article-editor.component';
import { createEmptySection } from './article-section.factory';

describe('ArticleEditorComponent', () => {
  let fixture: ComponentFixture<ArticleEditorComponent>;

  const article = createEmptyArticle();
  const isFirstSection = () => fixture.debugElement
    .queryAll(By.directive(SectionRendererComponent))
    .map(preview => (preview.componentInstance as SectionRendererComponent).isFirstSection());

  beforeEach(async () => {
    article.Structure.Rows = [createEmptySection('hero'), createEmptySection('title'), createEmptySection('hero')];
    TestBed.configureTestingModule({
      imports: [ArticleEditorComponent],
      providers: [
        { provide: CmsRequestService, useValue: { getArticle: () => of(article) } },
        { provide: TenantConfigurationService, useValue: { loadTenantStyle: vi.fn(), config: signal(undefined) } },
        { provide: AuthService, useValue: { isReadonly: signal(false), getTenantID: () => 'tenant1' } },
        { provide: AskSaveService, useValue: { dirty: signal(false), markDirty: vi.fn() } },
        { provide: AlertService, useValue: {} },
        { provide: ModalService, useValue: {} },
      ],
    });
    fixture = TestBed.createComponent(ArticleEditorComponent);
    fixture.componentRef.setInput('articleId', 'article1');
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('marks only the preview of the first section as first', () => {
    expect(isFirstSection()).toEqual([true, false, false]);
  });

  it('updates the first section when the order changes', () => {
    article.Structure.Rows.reverse();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(isFirstSection()).toEqual([true, false, false]);
  });
});
