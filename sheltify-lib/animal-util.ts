import { CmsAnimal } from './cms-types';

export function animalsByArticleId(animals: CmsAnimal[]): Record<string, CmsAnimal[]> {
  return animals.reduce((acc, animal) => {
    const key = animal.ArticleID ?? 'NoArticle'
    acc[key] = acc[key] ?? [];
    acc[key].push(animal);
    return acc;
  }, {} as Record<string, CmsAnimal[]>);
}

/** Articles of animals that have all found a home get no page on the website. */
export function hasAnimalArticlePage(animalsInArticle: CmsAnimal[]): boolean {
  return animalsInArticle.some(animal => animal.HomeFoundStatus !== 'yes');
}

const statiWithoutPatronSearch = ['in deutschland', 'bald in deutschland'];

/** Animals without a known birthday are never looking for patrons. */
export function isLookingForPatrons(animal: CmsAnimal, now = new Date()): boolean {
  if (animal.Patrons.trim() || animal.HomeFoundStatus !== 'no') return false;
  if (!animal.Birthday?.Valid || !animal.Birthday.Time) return false;

  const sixMonthsAgo = new Date(now);
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  if (new Date(animal.Birthday.Time) > sixMonthsAgo) return false;

  const stati = animal.Status.split(',').map(status => status.trim().toLowerCase());
  return !stati.some(status => statiWithoutPatronSearch.includes(status));
}

/** Rounded age as shown in the animal profile, e.g. "ca. 7 Monate" or "ca. 2 ½ Jahre". Empty without a birthday. */
export function animalAgeText(animal: CmsAnimal, now = new Date()): string {
  if (!animal.Birthday?.Valid || !animal.Birthday.Time) return '';
  const birthDate = new Date(animal.Birthday.Time);
  const months = Math.max(0, (now.getFullYear() - birthDate.getFullYear()) * 12 - birthDate.getMonth() + now.getMonth());

  if (months < 12) {
    return `ca. ${months} Monate`;
  }

  const yearsRounded = Math.round((months / 12) * 2) / 2;
  const yearsString = yearsRounded.toString().replace('.5', ' ½');
  return yearsString == '1' ? `ca. ${yearsString} Jahr` : `ca. ${yearsString} Jahre`;
}

const genderLabelsByKind: Record<string, Record<'male' | 'female', string>> = {
  Hund: { female: 'Hündin', male: 'Rüde' },
  Katze: { female: 'Katze', male: 'Kater' },
};

/** "Hündin", "Kater", or "weiblich"/"männlich" for animal kinds without own words. Empty without a gender. */
export function animalGenderLabel(animal: CmsAnimal, defaultAnimalKind = ''): string {
  if (!animal.Gender) return '';
  const labels = genderLabelsByKind[animal.AnimalKind || defaultAnimalKind] ?? { female: 'weiblich', male: 'männlich' };
  return labels[animal.Gender];
}

export function removeDuplicateAnimalsByArticleId(animals: CmsAnimal[]): CmsAnimal[] {
  const seen = new Set<string | number>();

  return animals.filter(animal => {
    if(!animal.ArticleID) return false;
    if (seen.has(animal.ArticleID)) {
      return false;
    }
    seen.add(animal.ArticleID);
    return true;
  });
}

export function getMultiAnimalTitle(animals: CmsAnimal[]): string {
  const names = animals.map(animal => animal.Name) ?? [];
  if (names.length == 1) {
    return names[0];
  }
  if (names.length == 2) {
    return `${names[0]} & ${names[1]}`;
  }
  return names.slice(0, -1).join(", ") + ` & ${names.at(-1)}`;
}

/**
 * Whether `date` lies between `from` and `to` (ISO strings, as set by the date pickers).
 * Both bounds are optional and inclusive; `to` includes the whole day.
 */
export function isDateBetween(date: string | Date, from: string | undefined, to: string | undefined): boolean {
  const time = new Date(date).getTime();
  if (from && time < new Date(from).getTime()) return false;
  if (to && time >= new Date(to).getTime() + 24 * 60 * 60 * 1000) return false;
  return true;
}

export function isAnimalHomeFoundBetween(animal: CmsAnimal, from: string | undefined, to: string | undefined) {
  if (animal.HomeFoundStatus !== 'yes') return false;
  if (!animal.HomeFoundAt?.Valid || !animal.HomeFoundAt.Time) return !from && !to;
  return isDateBetween(animal.HomeFoundAt.Time, from, to);
}

export function hasStatus(animal: CmsAnimal, status: string) {
  return animal.Status.split(',').includes(status)
}

/** AnimalStati of the tenant configuration is a comma separated list. Stati joined by "|" form a group of which an
 * animal can have only one, e.g. "Notfall,In Spaichingen|In Rumänien" -> [["Notfall"], ["In Spaichingen", "In Rumänien"]]. */
export function animalStatusGroups(animalStati: string | undefined): string[][] {
  return (animalStati ?? '').split(',')
    .map(entry => entry.split('|').map(status => status.trim()).filter(status => status))
    .filter(group => group.length > 0);
}

/** Bubble status of animals with `HomeFoundStatus` "requested". */
export const bubbleStatusRequested = 'Angefragt';
/** Bubble status of animals with `NoAdoption`. */
export const bubbleStatusNoAdoption = 'Nur Paten';
/** The bubble of this status shows the animal's `Where` instead of the status name, if it is set. */
const bubbleStatusWhere = 'in deutschland';

export const defaultAnimalBubbleStati = [bubbleStatusRequested, 'Dringend', 'in Deutschland', 'Vermittlungshilfe'];

export type AnimalBubble = {
  /** Themes color the bubble by this status, e.g. `.bubbles [data-status="Dringend"]` */
  status: string,
  text: string,
};

/** Bubbles of an animal card, in the order of `bubbleStati`. Besides animal stati, `bubbleStati` can contain
 * `bubbleStatusRequested` and `bubbleStatusNoAdoption`. */
export function animalBubbles(animal: CmsAnimal, bubbleStati = defaultAnimalBubbleStati): AnimalBubble[] {
  return bubbleStati
    .filter(status => {
      if (status === bubbleStatusRequested) return animal.HomeFoundStatus === 'requested';
      if (status === bubbleStatusNoAdoption) return animal.NoAdoption;
      return hasStatus(animal, status);
    })
    .map(status => ({
      status,
      text: status.toLowerCase() === bubbleStatusWhere && animal.Where?.trim() ? animal.Where : status,
    }));
}

/** Bubbles of a card showing several animals: those of every animal, each status only once unless the texts differ. */
export function multiAnimalBubbles(animals: CmsAnimal[], bubbleStati = defaultAnimalBubbleStati): AnimalBubble[] {
  const bubbles = animals.flatMap(animal => animalBubbles(animal, bubbleStati));
  const unique = bubbles.filter((bubble, i) => bubbles.findIndex(b => b.status === bubble.status && b.text === bubble.text) === i);
  return unique.sort((a, b) => bubbleStati.indexOf(a.status) - bubbleStati.indexOf(b.status));
}

/** Anchor of the animal chapter section (`SectionAnimalChapter`) of the animal with this name. */
export function animalChapterAnchor(animalName: string): string {
  return animalName.trim().toLowerCase().replace(/\s+/g, '-');
}