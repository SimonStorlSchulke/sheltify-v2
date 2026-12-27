import { Component, input, ChangeDetectionStrategy, OnInit, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TempDataLoader } from '@app/editor/article-editor/temp-data-loader';
import { SectionHomeFoundFeedback } from 'sheltify-lib/article-types';
import { DatePickerComponent } from '@app/forms/date-picker/date-picker.component';

@Component({
  selector: 'app-section-editor-home-found-feedback',
  imports: [
    FormsModule,
    DatePickerComponent,
  ],
  templateUrl: './section-editor-home-found-feedback.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './section-editor-home-found-feedback.component.scss',
})
export class SectionEditorHomeFoundFeedbackComponent implements OnInit {
  triggerRerender = output<void>();

  section = input.required<SectionHomeFoundFeedback>();

  readonly tempDataLoader = new TempDataLoader(this.section, () => this.triggerRerender.emit());

  ngOnInit() {
    // usually already loaded together with the article (and reloaded when the editor closes)
    if (!this.section().TempData?.length) this.tempDataLoader.load();
  }
}
