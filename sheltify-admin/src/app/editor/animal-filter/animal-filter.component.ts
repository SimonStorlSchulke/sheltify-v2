import { ChangeDetectionStrategy, Component, model } from '@angular/core';
import { CmsAnimal } from 'sheltify-lib/cms-types';

export interface AnimalFilter {
  gender: CmsAnimal['Gender'] | 'all';
  homeFoundStatus: CmsAnimal['HomeFoundStatus'];
}

export const defaultAnimalFilter: AnimalFilter = { gender: 'all', homeFoundStatus: 'no' };

export function matchesAnimalFilter(animal: CmsAnimal, filter: AnimalFilter): boolean {
  return (filter.gender === 'all' || animal.Gender === filter.gender)
    && animal.HomeFoundStatus === filter.homeFoundStatus;
}

@Component({
  selector: 'app-animal-filter',
  template: `
    <select aria-label="Nach Geschlecht filtern" [value]="filter().gender" (change)="set('gender', $any($event.target).value)">
      <option value="all">Alle Geschlechter</option>
      <option value="male">Männlich</option>
      <option value="female">Weiblich</option>
      <option value="">Unbekannt</option>
    </select>
    <select aria-label="Nach Vermittlungsstatus filtern" [value]="filter().homeFoundStatus" (change)="set('homeFoundStatus', $any($event.target).value)">
      <option value="no">Unvermittelt</option>
      <option value="reserved">Reserviert</option>
      <option value="yes">Zuhause gefunden</option>
    </select>
  `,
  styleUrl: './animal-filter.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnimalFilterComponent {
  filter = model<AnimalFilter>(defaultAnimalFilter);

  set<K extends keyof AnimalFilter>(key: K, value: AnimalFilter[K]) {
    this.filter.update(filter => ({ ...filter, [key]: value }));
  }
}
