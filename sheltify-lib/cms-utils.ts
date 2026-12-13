import { AnimalListOrder, SectionAnimalListDynamic } from './article-types';
import { CmsAnimal, CmsImage, SqlNullTime } from './cms-types';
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

function isCmsImage(obj: any): obj is CmsImage {
  return obj && typeof obj === 'object' && 'LargestAvailableSize' in obj;
}

export function collectCmsImageGuidsDeep<T>(input: T): string[] {
  const ids: string[] = [];

  function collect(obj: any) {
    if (!obj) return;

    if (isCmsImage(obj)) {
      if (obj.ID) ids.push(obj.ID);
      return;
    }

    if (Array.isArray(obj)) {
      obj.forEach(collect);
      return;
    }

    if (typeof obj === "object") {
      Object.values(obj).forEach(collect);
    }
  }

  collect(input);

  return [...new Set(ids.filter(Boolean))];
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
  const isReserved = (animal: CmsAnimal) => animal.HomeFoundStatus === 'reserved';

  return [
    ...frontAnimals,
    ...middleAnimals.filter(animal => !isReserved(animal)),
    ...middleAnimals.filter(isReserved),
    ...backAnimals,
  ];
}

/** The animals of a dynamic animal list, before the website visitor filters them. Animals that can't be adopted are never listed. */
export function animalListDynamicAnimals(content: SectionAnimalListDynamic['Content'], allAnimals: CmsAnimal[]): CmsAnimal[] {
  const animals = filterPublishedAndHasArticle(allAnimals).filter(animal =>
    !animal.NoAdoption
    && (!content.AnimalKind || animal.AnimalKind === content.AnimalKind)
    && !content.HomeFoundStatusExclude?.includes(animal.HomeFoundStatus)
    && !content.StatusExclude?.some(status => hasStatus(animal, status)));
  return sortOrderedAnimalList(content, animals);
}