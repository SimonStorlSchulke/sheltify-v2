import type { CmsArticle, Section, SectionAnimalChapter, SectionImages } from '../../sheltify-lib/article-types.ts';
import type { CmsImage } from '../../sheltify-lib/cms-types.ts';

/** An image section with the defaults of a new image section in the admin. */
export function newImageSection(mediaFiles: CmsImage[]): SectionImages {
  return {
    SectionType: 'image',
    BackgroundColor: '',
    Content: { Size: 'medium', Layout: 'horizontal', MediaFiles: mediaFiles, ShowCaptions: true },
  };
}

export function newAnimalChapter(animalId: string): SectionAnimalChapter {
  return { SectionType: 'animal-chapter', BackgroundColor: '', Content: { AnimalID: animalId } };
}

function isChapterOf(row: Section, animalId?: string): boolean {
  return row.SectionType === 'animal-chapter' && (animalId === undefined || row.Content.AnimalID === animalId);
}

function containsImageSection(row: Section): boolean {
  return row.SectionType === 'image'
    || (row.SectionType === 'columns' && row.Content.Columns.some(column => column.Sections.some(s => s.SectionType === 'image')));
}

/**
 * Inserts the section above the topmost image section of the article. In an article with several animals, that is
 * the topmost image section in the animal's chapter, or directly below the chapter heading if it has none yet.
 */
export function insertImageSection(article: CmsArticle, animalId: string, section: SectionImages) {
  const rows = article.Structure.Rows;
  const chapterCount = rows.filter(row => isChapterOf(row)).length;
  const ownChapter = rows.findIndex(row => isChapterOf(row, animalId));

  if (chapterCount > 1) {
    if (ownChapter === -1) {
      rows.push(newAnimalChapter(animalId), section);
      return;
    }
    const nextChapter = rows.findIndex((row, index) => index > ownChapter && isChapterOf(row));
    const chapterEnd = nextChapter === -1 ? rows.length : nextChapter;
    const firstImage = rows.findIndex((row, index) => index > ownChapter && index < chapterEnd && containsImageSection(row));
    rows.splice(firstImage === -1 ? ownChapter + 1 : firstImage, 0, section);
    return;
  }

  const firstImage = rows.findIndex(containsImageSection);
  if (firstImage !== -1) {
    rows.splice(firstImage, 0, section);
  } else {
    // stays below a chapter heading at the very top, so the images remain in the animal's chapter
    rows.splice(ownChapter === 0 ? 1 : 0, 0, section);
  }
}
