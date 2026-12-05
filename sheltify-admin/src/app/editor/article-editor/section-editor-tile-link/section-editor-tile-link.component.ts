import { Component, input, ChangeDetectionStrategy } from "@angular/core";
import { CheckboxInputComponent } from '@app/forms/checkbox-input/checkbox-input.component';
import { ImagePickerSingleComponent } from '@app/forms/image-picker-single/image-picker-single.component';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { PageLinkPickerButtonComponent } from '@app/ui/page-link-picker-button/page-link-picker-button.component';
import { SectionTileLink } from "sheltify-lib/article-types";

@Component({
  selector: "app-section-editor-tile-link",
  templateUrl: "./section-editor-tile-link.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ImagePickerSingleComponent,
    TextInputComponent,
    PageLinkPickerButtonComponent,
    CheckboxInputComponent,
  ]
})
export class SectionEditorTileLink {
  section = input.required<SectionTileLink>();

  setLink(link: string) {
    this.section().Content.Link = link;
  }
}
