import { Component, input, ChangeDetectionStrategy } from "@angular/core";
import { NumberInputComponent } from '@app/forms/number-input/number-input.component';
import { SectionSpecial } from "sheltify-lib/article-types";
import { ImagePickerSingleComponent } from '@app/forms/image-picker-single/image-picker-single.component';
import { TextInputComponent } from "@app/forms/text-input/text-input.component";
import { TextEditorComponent } from '@app/editor/text-editor/text-editor.component';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';

@Component({
  selector: "app-section-editor-special",
  imports: [TextInputComponent, ImagePickerSingleComponent, NumberInputComponent, TextEditorComponent, BtIconComponent],
  templateUrl: "./section-editor-special.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: "./section-editor-special.component.scss",
})
export class SectionEditorSpecialComponent {
  section = input.required<SectionSpecial>();
}
