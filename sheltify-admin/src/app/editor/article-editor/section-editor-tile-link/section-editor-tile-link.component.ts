import { Component, input, ChangeDetectionStrategy, inject } from "@angular/core";
import { CheckboxInputComponent } from '@app/forms/checkbox-input/checkbox-input.component';
import { ImagePickerSingleComponent } from '@app/forms/image-picker-single/image-picker-single.component';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { AskSaveService } from '@app/services/ask-save.service';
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
  private askSaveService = inject(AskSaveService);

  section = input.required<SectionTileLink>();

  setLink(link: string) {
    this.section().Content.Link = link;
    this.askSaveService.markDirty();
  }
}
