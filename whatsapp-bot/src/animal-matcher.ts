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

  const paddedText = ` ${normalizedText} `;
  const contained = animals.filter(a => {
    const name = normalizeName(a.Name);
    return name && paddedText.includes(` ${name} `);
  });
  // "Max und Moritz" names two animals, unless one name contains the other ("Moritz" in "Max Moritz")
  const names = new Set(contained.map(a => normalizeName(a.Name)));
  const longest = [...names].sort((a, b) => b.length - a.length)[0];
  if (!longest || [...names].some(n => !longest.includes(n))) {
    return undefined;
  }
  return preferred(contained.filter(a => normalizeName(a.Name) === longest));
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
