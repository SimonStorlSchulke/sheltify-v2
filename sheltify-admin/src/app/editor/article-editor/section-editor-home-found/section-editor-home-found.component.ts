import { Component, input, ChangeDetectionStrategy, output, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SectionHomeFound } from 'sheltify-lib/article-types';
import { DatePickerComponent } from '@app/forms/date-picker/date-picker.component';
import { TempDataLoader } from '@app/editor/article-editor/temp-data-loader';

@Component({
  selector: 'app-section-editor-home-found',
  imports: [
    FormsModule,
    DatePickerComponent,
  ],
  templateUrl: './section-editor-home-found.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './section-editor-home-found.component.scss',
})
export class SectionEditorHomeFoundComponent implements OnInit {
  section = input.required<SectionHomeFound>();

  triggerRerender = output<void>();

  readonly tempDataLoader = new TempDataLoader(this.section, () => this.triggerRerender.emit());

  ngOnInit() {
    // usually already loaded together with the article (and reloaded when the editor closes)
    if (!this.section().TempData?.length) this.tempDataLoader.load();
  }
}
