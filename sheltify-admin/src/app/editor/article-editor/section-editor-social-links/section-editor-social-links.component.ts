import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RadioButtonsInputComponent } from '@app/forms/radio-buttons-input/radio-buttons-input.component';
import { SectionSocialLinks, SocialLinkKey, SocialLinkKeys } from 'sheltify-lib/article-types';

@Component({
  selector: 'app-section-editor-social-links',
  imports: [RouterLink, RadioButtonsInputComponent],
  templateUrl: './section-editor-social-links.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SectionEditorSocialLinksComponent {
  section = input.required<SectionSocialLinks>();

  readonly linkOptions: string[] = [...SocialLinkKeys];
  readonly linkLabels = ['Instagram', 'Facebook', 'TikTok', 'YouTube'];

  shownLinks(): string[] {
    const hidden = this.section().Content?.HiddenLinks ?? [];
    return SocialLinkKeys.filter(key => !hidden.includes(key));
  }

  setShownLinks(shown: string[] | undefined) {
    const hiddenLinks: SocialLinkKey[] = SocialLinkKeys.filter(key => !shown?.includes(key));
    this.section().Content = { ...this.section().Content, HiddenLinks: hiddenLinks };
  }
}
