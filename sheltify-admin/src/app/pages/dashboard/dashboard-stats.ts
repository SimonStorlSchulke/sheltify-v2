import { CmsAnimal, CmsBlogEntry, CmsFormSubmission } from 'sheltify-lib/cms-types';
import { filterPublished } from 'sheltify-lib/cms-utils';
import { isLookingForPatrons } from 'sheltify-lib/animal-util';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Animals not touched for this many days are flagged as "stale" on the dashboard. */
export const STALE_AFTER_DAYS = 180;
/** Requests older than this many days are flagged on the dashboard. */
export const LONG_REQUESTED_AFTER_DAYS = 60;

export type AnimalStats = {
  total: number;
  available: number;
  published: number;
  drafts: number;
  requested: number;
  homeFoundThisYear: number;
  homeFoundLastYear: number;
  patronsNeeded: number;
};

export type CountEntry = { label: string; count: number };

export type AttentionEntry = { id: string; label: string; link: string[] };

export type AttentionItem = {
  key: string;
  label: string;
  hint: string;
  entries: AttentionEntry[];
};

export function isAnimalPublished(animal: CmsAnimal): boolean {
  return !!animal.PublishedAt?.Valid && !!animal.ArticleID && animal.ArticleID !== 'NoArticle';
}

export function isHomeFound(animal: CmsAnimal): boolean {
  return animal.HomeFoundStatus === 'yes';
}

export function isFormUnread(form: CmsFormSubmission): boolean {
  return !form.LastModifiedBy;
}

function homeFoundYear(animal: CmsAnimal): number | undefined {
  if (!isHomeFound(animal) || !animal.HomeFoundAt?.Valid || !animal.HomeFoundAt.Time) return undefined;
  return new Date(animal.HomeFoundAt.Time).getFullYear();
}

function daysSince(date: string | Date | undefined | null, now: Date): number | undefined {
  if (!date) return undefined;
  const time = new Date(date).getTime();
  if (isNaN(time)) return undefined;
  return Math.floor((now.getTime() - time) / DAY_MS);
}

export function computeAnimalStats(animals: CmsAnimal[], now = new Date()): AnimalStats {
  const year = now.getFullYear();
  const notHomeFound = animals.filter(a => !isHomeFound(a));

  return {
    total: animals.length,
    available: notHomeFound.filter(a => a.HomeFoundStatus !== 'requested').length,
    published: animals.filter(isAnimalPublished).length,
    drafts: notHomeFound.filter(a => !isAnimalPublished(a)).length,
    requested: animals.filter(a => a.HomeFoundStatus === 'requested').length,
    homeFoundThisYear: animals.filter(a => homeFoundYear(a) === year).length,
    homeFoundLastYear: animals.filter(a => homeFoundYear(a) === year - 1).length,
    patronsNeeded: animals.filter(a => isLookingForPatrons(a, now)).length,
  };
}

/** Animals that found a home, most recent first. */
export function recentHomeFound(animals: CmsAnimal[], amount: number): CmsAnimal[] {
  return animals
    .filter(a => isHomeFound(a) && a.HomeFoundAt?.Valid && a.HomeFoundAt.Time)
    .sort((a, b) => new Date(b.HomeFoundAt.Time!).getTime() - new Date(a.HomeFoundAt.Time!).getTime())
    .slice(0, amount);
}

/** Number of adoptions per year for the last `years` years (oldest first, current year last). */
export function homeFoundPerYear(animals: CmsAnimal[], years: number, now = new Date()): CountEntry[] {
  const currentYear = now.getFullYear();
  const result: CountEntry[] = [];
  for (let y = currentYear - years + 1; y <= currentYear; y++) {
    result.push({ label: String(y), count: animals.filter(a => homeFoundYear(a) === y).length });
  }
  return result;
}

/** Counts animals still in care (not home found) by a grouping key, sorted descending. */
export function countBy(animals: CmsAnimal[], keyFn: (a: CmsAnimal) => string[]): CountEntry[] {
  const counts = new Map<string, number>();
  for (const animal of animals) {
    for (const key of keyFn(animal)) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function countByKind(animals: CmsAnimal[], fallback = 'ohne Tierart'): CountEntry[] {
  return countBy(animals.filter(a => !isHomeFound(a)), a => [a.AnimalKind?.trim() || fallback]);
}

/** Counts by status; only stati configured for the tenant are considered (an animal can have several). */
export function countByStatus(animals: CmsAnimal[], configuredStati: string[]): CountEntry[] {
  const allowed = new Set(configuredStati.map(s => s.trim()).filter(Boolean));
  return countBy(
    animals.filter(a => !isHomeFound(a)),
    a => (a.Status ?? '').split(',').map(s => s.trim()).filter(s => allowed.has(s)),
  );
}

function animalEntries(animals: CmsAnimal[]): AttentionEntry[] {
  return animals.map(a => ({ id: a.ID, label: a.Name || 'ohne Namen', link: ['/tiere', a.ID] }));
}

function blogEntries(blogs: CmsBlogEntry[]): AttentionEntry[] {
  return blogs.map(b => ({ id: b.ID, label: b.Title || 'ohne Titel', link: ['/blog', b.ID] }));
}

/** Things editors probably want to fix. Only animals still in care are considered. Empty groups are omitted. */
export function computeAttentionItems(animals: CmsAnimal[], blogs: CmsBlogEntry[], now = new Date()): AttentionItem[] {
  const inCare = animals.filter(a => !isHomeFound(a));
  const published = inCare.filter(isAnimalPublished);

  const items: AttentionItem[] = [
    {
      key: 'no-portrait',
      label: 'Veröffentlicht ohne Portrait',
      hint: 'Diese Tiere erscheinen auf der Website ohne Vorschaubild.',
      entries: animalEntries(published.filter(a => !a.PortraitID && !a.Portrait)),
    },
    {
      key: 'no-description',
      label: 'Veröffentlicht ohne Beschreibung',
      hint: 'Eine kurze Beschreibung hilft bei der Vermittlung.',
      entries: animalEntries(published.filter(a => !a.Description?.trim())),
    },
    {
      key: 'dog-no-shoulder-height',
      label: 'Schulterhöhe nicht angegeben',
      hint: 'Bei Hunden ist die Größe für viele Interessenten entscheidend.',
      entries: animalEntries(inCare.filter(a => a.AnimalKind === 'Hund' && !a.ShoulderHeightCm)),
    },
    {
      key: 'unpublished',
      label: 'Nicht veröffentlicht',
      hint: 'Diese Tiere sind noch nicht auf der Website sichtbar (nicht veröffentlicht oder ohne Artikel).',
      entries: animalEntries(inCare.filter(a => !isAnimalPublished(a))),
    },
    {
      key: 'long-requested',
      label: `Seit über ${LONG_REQUESTED_AFTER_DAYS} Tagen angefragt`,
      hint: 'Ist die Vermittlung abgeschlossen? Dann den Status auf "Zuhause gefunden" setzen.',
      entries: animalEntries(inCare.filter(a => a.HomeFoundStatus === 'requested'
        && (daysSince(a.UpdatedAt, now) ?? 0) > LONG_REQUESTED_AFTER_DAYS)),
    },
    {
      key: 'stale',
      label: `Seit über ${STALE_AFTER_DAYS} Tagen nicht aktualisiert`,
      hint: 'Ein aktuelles Foto oder Update hält das Profil interessant.',
      entries: animalEntries(published.filter(a => (daysSince(a.UpdatedAt, now) ?? 0) > STALE_AFTER_DAYS)),
    },
    {
      key: 'blog-no-image',
      label: 'Veröffentlichte Blogeinträge ohne Bild',
      hint: 'Diese Einträge erscheinen auf der Website ohne Vorschaubild.',
      entries: blogEntries(filterPublished(blogs).filter(b => !b.Thumbnail)),
    },
  ];

  return items.filter(item => item.entries.length > 0);
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/** Formats a byte count with 1024 steps and German number format, e.g. "1,5 MB". */
export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = unit == 0 || value >= 100 ? 0 : 1;
  return `${value.toLocaleString('de-DE', { maximumFractionDigits: digits })} ${BYTE_UNITS[unit]}`;
}
