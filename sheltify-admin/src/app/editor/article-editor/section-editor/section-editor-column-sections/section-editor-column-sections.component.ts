import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { SectionEditorBlogsComponent } from '@app/editor/article-editor/section-editor-blogs/section-editor-blogs.component';
import { SectionEditorFileComponent } from '@app/editor/article-editor/section-editor-file/section-editor-file.component';
import { SectionEditorFormComponent } from '@app/editor/article-editor/section-editor-form/section-editor-form.component';
import { SectionEditorHomeFoundFeedbackComponent } from '@app/editor/article-editor/section-editor-home-found-feedback/section-editor-home-found-feedback.component';
import { SectionEditorHomeFoundComponent } from '@app/editor/article-editor/section-editor-home-found/section-editor-home-found.component';
import { SectionEditorSpecialComponent } from '@app/editor/article-editor/section-editor-special/section-editor-special.component';
import { SectionEditorTileLink } from '@app/editor/article-editor/section-editor-tile-link/section-editor-tile-link.component';
import { SectionEditorTeamMember } from '@app/editor/article-editor/section-editor-team-member/section-editor-team-member.component';
import { SectionEditorSocialLinksComponent } from '@app/editor/article-editor/section-editor-social-links/section-editor-social-links.component';
import { Section } from 'sheltify-lib/article-types';
import { SectionEditorHeroComponent } from '@app/editor/article-editor/section-editor-hero/section-editor-hero.component';
import { SectionEditorHtmlComponent } from '@app/editor/article-editor/section-editor-html/section-editor-html.component';
import { SectionEditorImagesComponent } from '@app/editor/article-editor/section-editor-images/section-editor-images.component';
import { SectionEditorTitleComponent } from '@app/editor/article-editor/section-editor-title/section-editor-title.component';
import { SectionEditorVideoComponent } from '@app/editor/article-editor/section-editor-video/section-editor-video.component';
import { SectionEditorTextComponent } from '@app/editor/article-editor/text-section-editor/section-editor-text.component';

/** Editor for a section inside a column - like section-editor-all-sections, without the types not allowed in columns. */
@Component({
  selector: 'app-section-editor-column-sections',
  imports: [
    SectionEditorHeroComponent,
    SectionEditorHtmlComponent,
    SectionEditorImagesComponent,
    SectionEditorTextComponent,
    SectionEditorTitleComponent,
    SectionEditorVideoComponent,
    SectionEditorBlogsComponent,
    SectionEditorFileComponent,
    SectionEditorFormComponent,
    SectionEditorHomeFoundComponent,
    SectionEditorSpecialComponent,
    SectionEditorHomeFoundFeedbackComponent,
    SectionEditorTeamMember,
    SectionEditorTileLink,
    SectionEditorSocialLinksComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './section-editor-column-sections.component.html',
})
export class SectionEditorColumnSectionsComponent {
  section = input.required<Section>();
}
