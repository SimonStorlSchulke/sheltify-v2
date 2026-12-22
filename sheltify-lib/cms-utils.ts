import { AnimalListOrder, SectionAnimalListDynamic } from './article-types';
import { CmsAnimal, SqlNullTime } from './cms-types';
import { hasStatus } from './animal-util';

type SortDate = string | Date | null | undefined;

function sortByPriorityAndDate<T extends { Priority: number }>(entries: T[], getDate: (entry: T) => SortDate) {
  return entries.sort((a, b) => {
    if (a.Priority !== b.Priority) {
      return b.Priority - a.Priority;
    }
    const dateA = new Date(getDate(a) ?? "2000-01-01").getTime();
    const dateB = new Date(getDate(b) ?? "2000-01-01").getTime();
    return dateB - dateA;
  });
}

export function sortByPriorityAndUpdatedAt<T extends { Priority: number; UpdatedAt?: SortDate }>(entries: T[]) {
  return sortByPriorityAndDate(entries, entry => entry.UpdatedAt);
}

/** Drafts are sorted by their creation date. */
export function sortByPriorityAndPublishedAt<T extends { Priority: number; PublishedAt?: SqlNullTime; CreatedAt?: SortDate }>(entries: T[]) {
  return sortByPriorityAndDate(entries, entry => entry.PublishedAt?.Valid ? entry.PublishedAt.Time : entry.CreatedAt);
}

export function filterPublished<T extends {PublishedAt?: { Valid: boolean }}>(list: T[]) {
  return list.filter(entry => entry.PublishedAt?.Valid);
}

export function filterPublishedAndHasArticle<T extends {PublishedAt?: { Valid: boolean }, ArticleID?: string}>(list: T[]) {
  return list.filter(entry => !!entry.ArticleID && entry.PublishedAt?.Valid);
}


export function sortOrderedAnimalList(order: AnimalListOrder, animals: CmsAnimal[]): CmsAnimal[] {
  const frontAnimals: CmsAnimal[] = [];
  const backAnimals: CmsAnimal[] = [];

  for (const id of order.AnimalIdsFront ?? []) {
    const animal = animals.find(animal => animal.ID === id);
    if (animal) frontAnimals.push(animal);
  }

  for (const id of order.AnimalIdsBack ?? []) {
    const animal = animals.find(animal => animal.ID === id);
    if (animal) backAnimals.push(animal);
  }

  const middleAnimals = animals.filter(a => !order.AnimalIdsFront?.includes(a.ID) && !order.AnimalIdsBack?.includes(a.ID));

  sortByPriorityAndUpdatedAt(middleAnimals);
  const isRequested = (animal: CmsAnimal) => animal.HomeFoundStatus === 'requested';

  return [
    ...frontAnimals,
    ...middleAnimals.filter(animal => !isRequested(animal)),
    ...middleAnimals.filter(isRequested),
    ...backAnimals,
  ];
}

/** The animals of a dynamic animal list, before the website visitor filters them. */
export function animalListDynamicAnimals(content: SectionAnimalListDynamic['Content'], allAnimals: CmsAnimal[]): CmsAnimal[] {
  const animals = filterPublishedAndHasArticle(allAnimals).filter(animal =>
    (!content.AnimalKind || animal.AnimalKind === content.AnimalKind)
    && !content.HomeFoundStatusExclude?.includes(animal.HomeFoundStatus)
    && !content.StatusExclude?.some(status => hasStatus(animal, status)));
  return sortOrderedAnimalList(content, animals);
}

/** The animals of the patrons section: all published animals with patrons, sorted by name. */
export function animalsWithPatrons(allAnimals: CmsAnimal[]): CmsAnimal[] {
  return filterPublishedAndHasArticle(allAnimals)
    .filter(animal => !!animal.Patrons?.trim())
    .sort((a, b) => a.Name.localeCompare(b.Name, 'de', { numeric: true }));
}
