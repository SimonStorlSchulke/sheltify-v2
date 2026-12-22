import { CmsRequestService } from '@app/services/cms-request.service';
import { SectionType } from 'sheltify-lib/article-types';
import { CmsImage, CmsImagesSize } from 'sheltify-lib/cms-types';
import { getImagePath } from 'sheltify-lib/image-utils';

export const sectionLabels = new Map<SectionType, string>([
  ['title', 'Überschrift'],
  ['text', 'Textsektion'],
  ['image', 'Bildersektion'],
  ['video', 'Videosektion'],
  ['html', 'HTML'],
  ['animal-list', 'Tierliste (statisch)'],
  ['animal-list-dynamic', 'Tierliste (dynamisch)'],
  ['separator-x', 'Trenner'],
  ['spacer', 'Abstand'],
  ['hero', 'Hero'],
  ['columns', 'Spalten'],
  ['form', 'Formular'],
  ['home-found','Vermittelte Tiere'],
  ['home-found-feedback','Rückmeldungen'],
  ['animal-updates','Tier-Updates'],
  ['animal-patrons','Tiere mit Paten'],
  ['blogs','Blogeinträge Übersicht'],
  ['team-member','Teammitglied'],
  ['tile-link','Kachellink'],
  ['social-links','Social Media Links'],
  ['file', 'Datei'],
  ['animal-chapter', 'Tierabschnitt'],
]);

export function getImageFormatUrl(image: CmsImage, requestedSize: CmsImagesSize): string {
  return `${CmsRequestService.publicApiUrl}uploads/${getImagePath(image, requestedSize)}`;
}

export function getLargestAvailableImageSize(requestedSize: CmsImagesSize, image: CmsImage): CmsImagesSize {
  const sizeOrder: CmsImagesSize[] = ['thumbnail', 'small', 'medium', 'large', 'xlarge'];

  const requestedIndex = sizeOrder.indexOf(requestedSize);
  const availableIndex = sizeOrder.indexOf(image.LargestAvailableSize);

  if (availableIndex <= requestedIndex) {
    return image.LargestAvailableSize;
  } else {
    return sizeOrder[requestedIndex];
  }
}
