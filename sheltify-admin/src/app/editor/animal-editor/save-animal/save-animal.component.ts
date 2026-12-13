import { Component, computed, signal, ChangeDetectionStrategy } from '@angular/core';
import { CmsAnimal } from 'sheltify-lib/cms-types';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { FinishableDialog } from '@app/services/modal.service';

export type SaveAnimalOptions = {
  updateNote: string,
  pushUpdate: boolean,
  /** Animals the update is about. */
  updatedAnimalIds: string[],
};

@Component({
  selector: 'app-save-animal',
  imports: [
    TextInputComponent
  ],
  templateUrl: './save-animal.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './save-animal.component.scss',
})
export class SaveAnimalComponent extends FinishableDialog<SaveAnimalOptions> {
  animalName = '';
  /** All animals of the article. With more than one, the update is about the selected ones only. */
  animals: CmsAnimal[] = [];
  updateNote = signal<string>('');
  selectedAnimalIds = signal<string[]>([]);

  canPushUpdate = computed(() => this.animals.length <= 1 || this.selectedAnimalIds().length > 0);

  isSelected(animal: CmsAnimal): boolean {
    return this.selectedAnimalIds().includes(animal.ID);
  }

  toggleAnimal(animal: CmsAnimal) {
    this.selectedAnimalIds.update(ids => ids.includes(animal.ID) ? ids.filter(id => id !== animal.ID) : [...ids, animal.ID]);
  }

  sendSaveInfo(pushUpdate: boolean) {
    if (pushUpdate && !this.canPushUpdate()) return;
    this.finishWith({
      updateNote: this.updateNote(),
      pushUpdate,
      updatedAnimalIds: this.animals.length > 1 ? this.selectedAnimalIds() : this.animals.map(animal => animal.ID),
    });
  }
}
