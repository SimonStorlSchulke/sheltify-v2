import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { AlertService } from '@app/services/alert.service';
import { AnimalService } from '@app/services/animal.service';
import { AskSaveService } from '@app/services/ask-save.service';
import { AuthService } from '@app/services/auth.service';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { CmsImageDirective } from '@app/ui/cms-image.directive';
import { isLookingForPatrons } from 'sheltify-lib/animal-util';
import { CmsAnimal } from 'sheltify-lib/cms-types';

type PatronsGroupKey = 'looking' | 'found';

@Component({
  selector: 'app-patrons',
  imports: [
    BtIconComponent,
    CmsImageDirective,
    RouterLink,
    TextInputComponent,
  ],
  templateUrl: './patrons.component.html',
  styleUrl: './patrons.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PatronsComponent {
  readonly isReadonly = inject(AuthService).isReadonly;
  protected askSaveService = inject(AskSaveService);
  private animalService = inject(AnimalService);
  private alertService = inject(AlertService);

  search = signal('');
  activeKey = signal<PatronsGroupKey>('looking');

  // Edits mutate the animals in place and don't re-trigger this computed. It must not depend on the search,
  // otherwise searching would move animals with unsaved edits to the other group.
  private groups = computed((): { key: PatronsGroupKey; label: string; animals: CmsAnimal[] }[] => {
    const animals = [...this.animalService.animals()].sort((a, b) => a.Name.localeCompare(b.Name, 'de', { numeric: true }));
    return [
      { key: 'looking', label: 'Paten gesucht', animals: animals.filter(animal => isLookingForPatrons(animal)) },
      { key: 'found', label: 'Mit Paten', animals: animals.filter(animal => !!animal.Patrons.trim()) },
    ];
  });

  visibleGroups = computed(() => {
    const search = this.search().trim().toLowerCase();
    return this.groups().map(group => ({
      ...group,
      animals: group.animals.filter(animal => animal.Name.toLowerCase().includes(search)
        || animal.Patrons.toLowerCase().includes(search)),
    }));
  });

  activeGroup = computed(() => this.visibleGroups().find(group => group.key === this.activeKey())!);

  constructor() {
    this.animalService.reloadAnimals();
    this.askSaveService.registerSaveHandler(ids => this.saveAnimals(ids), inject(DestroyRef));
  }

  private async saveAnimals(ids: string[]): Promise<boolean> {
    const failed: string[] = [];
    for (const animal of this.animalService.animals().filter(animal => ids.includes(animal.ID))) {
      try {
        animal.Patrons = animal.Patrons.trim();
        await this.animalService.save(animal, false);
        this.askSaveService.cleanId(animal.ID);
      } catch (error) {
        console.error(error);
        failed.push(animal.Name);
      }
    }
    if (failed.length > 0) {
      this.alertService.openToast(`Nicht gespeichert: ${failed.join(', ')}`, 'Patenschaften', 'warning');
      return false;
    }
    this.animalService.animals.update((animals: CmsAnimal[]) => [...animals]);
    return true;
  }
}
