import type { SectionSpecial } from 'sheltify-lib/article-types';
import { CmsAnimal, CmsImage } from 'sheltify-lib/cms-types';
import { hasStatus } from 'sheltify-lib/dist/animal-util';

export function getPropValue<T extends string | number | boolean | CmsImage>(section: SectionSpecial, propName: string): T {
  const index = section.Content.Properties.findIndex(prop => prop[0] === propName);
  return section.Content.PropertyValues[index];
}

export function searchAnimal(search: string, animalKind: string, allAnimals: CmsAnimal[]): CmsAnimal[] {
    const dogs = allAnimals.filter(animal => animal.AnimalKind == animalKind)
    return search.length > 0
      ? dogs.filter(animal => animal.Name.toLowerCase().includes(search.toLowerCase()))
      : dogs
}


export function sortAnimalsByStatus(animals: CmsAnimal[], stati: string[]) {
  const map = new Map<string, CmsAnimal[]>(
    stati.map(status => [status, []])
  );

  for (const animal of animals) {
    const status = stati.find(status => hasStatus(animal, status));

    if (status !== undefined) {
      map.get(status)!.push(animal);
    }
  }
  return map;
}