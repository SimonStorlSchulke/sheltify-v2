import { CmsAnimal, CmsBlogEntry, CmsFormSubmission } from 'sheltify-lib/cms-types';
import { filterPublished } from 'sheltify-lib/cms-utils';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Animals not touched for this many days are flagged as "stale" on the dashboard. */
export const STALE_AFTER_DAYS = 180;
/** Requests older than this many days are flagged on the dashboard. */
export const LONG_REQUESTED_AFTER_DAYS = 60;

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

function daysSince(date: string | Date | undefined | null, now: Date): number | undefined {
  if (!date) return undefined;
  const time = new Date(date).getTime();
  if (isNaN(time)) return undefined;
  return Math.floor((now.getTime() - time) / DAY_MS);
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
