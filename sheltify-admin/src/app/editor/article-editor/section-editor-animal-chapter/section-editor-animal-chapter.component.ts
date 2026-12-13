import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { animalChapterAnchor } from 'sheltify-lib/animal-util';
import { SectionAnimalChapter } from 'sheltify-lib/article-types';

@Component({
  selector: 'app-section-editor-animal-chapter',
  templateUrl: './section-editor-animal-chapter.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SectionEditorAnimalChapterComponent {
  section = input.required<SectionAnimalChapter>();

  readonly animalChapterAnchor = animalChapterAnchor;
}
