import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { SectionSpacer, SpacerHeights } from 'sheltify-lib/article-types';
import { RadioButtonsInputComponent } from '@app/forms/radio-buttons-input/radio-buttons-input.component';

@Component({
  selector: 'app-section-editor-spacer',
  imports: [RadioButtonsInputComponent],
  templateUrl: './section-editor-spacer.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SectionEditorSpacerComponent {
  section = input.required<SectionSpacer>();

  readonly heightOptions = SpacerHeights.map(String);
  readonly heightLabels = SpacerHeights.map(height => `${height} px`);

  setHeight(height: string | undefined) {
    const parsed = Number(height) as SectionSpacer['Content']['Height'];
    if (SpacerHeights.includes(parsed)) this.section().Content.Height = parsed;
  }
}
