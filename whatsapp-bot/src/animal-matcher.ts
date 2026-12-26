import type { CmsAnimal } from '../../sheltify-lib/cms-types.ts';

export type MatchableAnimal = Pick<CmsAnimal, 'ID' | 'Name' | 'HomeFoundStatus' | 'UpdatedAt'>;

/** Lower case without accents and punctuation, so "Bällchen!" and "baellchen" don't need to be typed exactly. */
export function normalizeName(text: string): string {
  return text
    .toLowerCase()
    .replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue').replaceAll('ß', 'ss')
    .normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * The animal a message names: the whole message is the name, or the name is contained as whole words
 * ("Bello beim Spaziergang"). Undefined if no animal or several different names are found.
 * Of several animals with the same name, the one not yet adopted and changed last wins.
 */
export function findAnimal<T extends MatchableAnimal>(text: string, animals: T[]): T | undefined {
  const normalizedText = normalizeName(text);
  if (!normalizedText) {
    return undefined;
  }

  const exact = animals.filter(a => normalizeName(a.Name) === normalizedText);
  if (exact.length > 0) {
    return preferred(exact);
  }

  const contained = containedAnimals(normalizedText, animals);
  // "Max und Moritz" names two animals, unless one name contains the other ("Moritz" in "Max Moritz")
  const names = new Set(contained.map(a => normalizeName(a.Name)));
  const longest = [...names].sort((a, b) => b.length - a.length)[0];
  if (!longest || [...names].some(n => !longest.includes(n))) {
    return undefined;
  }
  return preferred(contained.filter(a => normalizeName(a.Name) === longest));
}

/** Splits "Bello; im Winter 2026" into the text with the name and the heading for the images. */
export function splitHeading(text: string): { nameText: string, heading?: string } {
  const separator = text.indexOf(';');
  if (separator === -1) {
    return { nameText: text };
  }
  const heading = text.slice(separator + 1).replace(/\s+/g, ' ').trim();
  return { nameText: text.slice(0, separator), heading: heading || undefined };
}

/** Whether the message names different animals, like "Bello und Luna". */
export function namesSeveralAnimals(text: string, animals: MatchableAnimal[]): boolean {
  return containedAnimals(normalizeName(text), animals).length > 0 && !findAnimal(text, animals);
}

function containedAnimals<T extends MatchableAnimal>(normalizedText: string, animals: T[]): T[] {
  const paddedText = ` ${normalizedText} `;
  return animals.filter(a => {
    const name = normalizeName(a.Name);
    return name && paddedText.includes(` ${name} `);
  });
}

/** Words of short messages that are no animal names, normalized. */
const CHAT_WORDS = new Set([
  'danke', 'dankeschoen', 'ok', 'okay', 'super', 'toll', 'suess', 'ja', 'nein', 'hallo', 'hi', 'lg', 'top', 'schoen',
  'wow', 'haha', 'gut', 'prima', 'klasse', 'cool', 'lieb', 'mega', 'perfekt', 'genau', 'stimmt', 'gerne', 'bitte',
  'sorry', 'juhu', 'yay', 'oh', 'ach', 'hihi', 'jaa', 'jap', 'nee', 'noch', 'mehr', 'auch', 'und', 'oder',
  'so', 'sehr', 'ist', 'sind', 'das', 'die', 'der', 'den', 'dem', 'ein', 'eine', 'von', 'vom', 'mit', 'fuer', 'im', 'am',
  'hier', 'jetzt', 'heute', 'gestern', 'morgen', 'gleich', 'fertig', 'alle', 'alles', 'weitere', 'neu', 'neue', 'neuer',
  'neues', 'kommt', 'kommen', 'bild', 'bilder', 'foto', 'fotos', 'video', 'videos', 'hund', 'hunde', 'huendin', 'ruede',
]);

/**
 * Whether a message that names no known animal can be the name of a new one: one to three words with letters that
 * fit the name length of 2 to 32 characters, and no question or usual short reply like "Danke" or "Süß!".
 */
export function isPossibleNewAnimalName(text: string): boolean {
  const trimmed = text.trim();
  const normalized = normalizeName(trimmed);
  const words = normalized.split(' ').filter(Boolean);
  return trimmed.length >= 2 && trimmed.length <= 32
    && words.length >= 1 && words.length <= 3
    && /\p{L}/u.test(normalized)
    && !trimmed.includes('?')
    && !/https?:|www\./i.test(trimmed)
    && !words.every(word => CHAT_WORDS.has(word));
}

function preferred<T extends MatchableAnimal>(candidates: T[]): T {
  return [...candidates].sort((a, b) => {
    const aAdopted = a.HomeFoundStatus === 'yes' ? 1 : 0;
    const bAdopted = b.HomeFoundStatus === 'yes' ? 1 : 0;
    if (aAdopted !== bAdopted) {
      return aAdopted - bAdopted;
    }
    return String(b.UpdatedAt ?? '').localeCompare(String(a.UpdatedAt ?? ''));
  })[0]!;
}
