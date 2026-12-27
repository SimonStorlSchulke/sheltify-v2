import { Component, input, OnInit, output, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AnimalBubbleStatiInputComponent } from '@app/editor/article-editor/animal-bubble-stati-input/animal-bubble-stati-input.component';
import { SectionAnimalUpdates } from 'sheltify-lib/article-types';
import { TempDataLoader } from '@app/editor/article-editor/temp-data-loader';
import { NumberInputComponent } from '@app/forms/number-input/number-input.component';
import { SelectInputComponent } from '@app/forms/select-input/select-input.component';

@Component({
  selector: 'app-section-editor-animal-updates',
  imports: [
    FormsModule,
    SelectInputComponent,
    NumberInputComponent,
    AnimalBubbleStatiInputComponent,
  ],
  templateUrl: './section-editor-animal-updates.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './section-editor-animal-updates.component.scss',
})
export class SectionEditorAnimalUpdatesComponent implements OnInit {
  section = input.required<SectionAnimalUpdates>();
  triggerRerender = output<void>();

  readonly tempDataLoader = new TempDataLoader(this.section, () => this.triggerRerender.emit());

  ngOnInit() {
    // usually already loaded together with the article (and reloaded when the editor closes)
    if (!Object.keys(this.section().TempAnimalsByArticle ?? {}).length) this.tempDataLoader.load();
  }
}
