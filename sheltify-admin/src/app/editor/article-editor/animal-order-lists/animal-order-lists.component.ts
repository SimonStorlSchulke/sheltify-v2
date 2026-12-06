import { CdkDragDrop, DragDropModule, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AlertService } from '@app/services/alert.service';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { CmsImageDirective } from '@app/ui/cms-image.directive';
import { AnimalListOrder } from 'sheltify-lib/article-types';
import { CmsAnimal } from 'sheltify-lib/cms-types';

type ListId = 'front' | 'middle' | 'back';

/** Lets animals be placed explicitly at the front or back of an animal list via drag & drop. */
@Component({
  selector: 'app-animal-order-lists',
  imports: [DragDropModule, RouterLink, BtIconComponent, CmsImageDirective],
  templateUrl: './animal-order-lists.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './animal-order-lists.component.scss',
})
export class AnimalOrderListsComponent {
  private alertService = inject(AlertService);

  /** All animals of the list */
  animals = input.required<CmsAnimal[]>();
  /** Edited in place */
  order = input.required<AnimalListOrder>();
  orderChange = output<void>();

  protected readonly listDefinitions: { id: ListId, label: string, connectedTo: ListId[] }[] = [
    { id: 'front', label: 'Vorne anzuzeigende Tiere', connectedTo: ['middle', 'back'] },
    { id: 'middle', label: 'Automatisch sortierte Tiere in der Mitte', connectedTo: ['front', 'back'] },
    { id: 'back', label: 'Hinten anzuzeigende Tiere', connectedTo: ['front', 'middle'] },
  ];

  /** The order is edited in place, so the lists are recomputed on this signal. */
  private orderVersion = signal(0);

  protected lists = computed<Record<ListId, CmsAnimal[]>>(() => {
    this.orderVersion();
    const animalMap = new Map(this.animals().map(animal => [animal.ID, animal]));
    // missing in older articles
    const frontIds = this.order().AnimalIdsFront ?? [];
    const backIds = this.order().AnimalIdsBack ?? [];
    const toAnimals = (ids: string[]) => ids.map(id => animalMap.get(id)).filter(animal => !!animal);

    return {
      front: toAnimals(frontIds),
      middle: this.animals().filter(animal => !frontIds.includes(animal.ID) && !backIds.includes(animal.ID)),
      back: toAnimals(backIds),
    };
  });

  protected drop(event: CdkDragDrop<CmsAnimal[]>) {
    const order = this.order();
    const ids: Record<ListId, string[] | null> = {
      front: [...order.AnimalIdsFront ?? []],
      middle: null,
      back: [...order.AnimalIdsBack ?? []],
    };
    const source = ids[event.previousContainer.id as ListId];
    const target = ids[event.container.id as ListId];

    if (source && source === target) {
      moveItemInArray(source, event.previousIndex, event.currentIndex);
    } else if (source && target) {
      transferArrayItem(source, target, event.previousIndex, event.currentIndex);
    } else if (target) {
      target.splice(event.currentIndex, 0, event.previousContainer.data[event.previousIndex].ID);
    } else if (source) {
      source.splice(event.previousIndex, 1);
    } else {
      return;
    }

    order.AnimalIdsFront = ids.front!;
    order.AnimalIdsBack = ids.back!;
    this.orderVersion.update(version => version + 1);
    this.orderChange.emit();
  }

  protected showExplanation() {
    this.alertService.openAlert('Reihefolge der Tierliste', 'In diesem Bereich kann die Reihenfolge der Liste geändert werden. Um Tiere explizit weiter vorne oder hinten anzuzeigen, können sie per drag & drop aus der mittleren Liste in die obere oder untere Liste gezogen werden. Dort können sie auch in beliebiger Reihenfolge angeordnet werden. Die Tiere in der mittleren liste werden automatisch nach dem letzten Änderungsdatum sortiert - zuletzt geänderte vorne.')
  }
}
