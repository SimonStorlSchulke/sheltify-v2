import type { SectionType } from 'sheltify-lib/article-types.ts';

const titleLikeSections: SectionType[] = ['title', 'animal-chapter'];

/**
 * Classes for the vertical spacing of the section at index i, styled in Article.astro:
 * title-like sections sit close to the section below them.
 * @param firstReducedTopIndex the first index whose top padding may be reduced after a title-like section
 */
export function sectionSpacingClasses(sectionTypes: SectionType[], i: number, firstReducedTopIndex = 1): string {
  const isTitleLike = titleLikeSections.includes(sectionTypes[i]);
  const isAfterTitleLike = i > 0 && titleLikeSections.includes(sectionTypes[i - 1]);
  const startsChapter = sectionTypes[i] === 'animal-chapter';
  return (isAfterTitleLike && !startsChapter && i >= firstReducedTopIndex ? ' reduced-top-padding' : '')
    + (isTitleLike ? ' reduced-bot-padding' : '')
    + (sectionTypes[i] === 'title' && isAfterTitleLike ? ' title-after-title' : '');
}
