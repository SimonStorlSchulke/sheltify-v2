import { Component, input, ChangeDetectionStrategy } from "@angular/core";
import { ImagePickerSingleComponent } from '@app/forms/image-picker-single/image-picker-single.component';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { SectionTileLink } from "sheltify-lib/article-types";

@Component({
  selector: "app-section-editor-tile-link",
  templateUrl: "./section-editor-tile-link.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ImagePickerSingleComponent,
    TextInputComponent
  ]
})
export class SectionEditorTileLink {
  section = input.required<SectionTileLink>();
}
