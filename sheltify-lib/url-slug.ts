import type { CmsAnimal } from './cms-types';

const escapes: Record<string, string> = {
  '~': '~t',
  '?': '~q',
  '/': '~s',
  '%': '~p',
  '#': '~h',
  '-': '~d',
};

const unescapes: Record<string, string> = Object.fromEntries(
  Object.entries(escapes).map(([char, code]) => [code[1], char]),
);

/** Escapes characters that would break a URL path segment. "-" is kept, so it can't be decoded back. */
function escapeUrlSegment(text: string): string {
  return text.replace(/[~?/%#]/g, char => escapes[char]);
}

export function encodeBlogTitle(title: string): string {
  return title
    .replace(/[~?/%#\-]/g, char => escapes[char])
    .replace(/\s+/g, '-');
}

export function decodeBlogTitle(slug: string): string {
  return slug
    .replace(/-/g, ' ')
    .replace(/~(.)/g, (match, code) => unescapes[code] ?? match);
}

export function blogPathFromTitle(title: string): string {
  return '/blog/' + encodeBlogTitle(title);
}

/**
 * Path segment of the article page shared by the given animals. The page gets its animals via props,
 * so the segment only needs to be unique, not decodable.
 */
export function animalArticleSegment(animalsInArticle: CmsAnimal[]): string {
  return [...animalsInArticle]
    .sort((a, b) => a.ID.localeCompare(b.ID))
    .map(animal => escapeUrlSegment(animal.Name))
    .join('-');
}

export function animalArticlePath(animalsInArticle: CmsAnimal[]): string {
  return '/tierartikel/' + animalArticleSegment(animalsInArticle);
}
