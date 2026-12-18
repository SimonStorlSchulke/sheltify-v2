import type { CmsImage, CmsImagesSize } from './cms-types';

/** svgs are stored unconverted as <ID>.svg instead of scaled webps */
export function isSvgFileName(fileName: string | undefined): boolean {
  return !!fileName?.toLowerCase().endsWith('.svg');
}

export function isSvgImage(image: CmsImage): boolean {
  return isSvgFileName(image.OriginalFileName);
}

/** Non-image files are stored unchanged as <ID><extension of the original file name> */
export function getNonImageFileName(media: CmsImage): string {
  const extension = media.OriginalFileName.match(/\.[^./\\]*$/)?.[0] ?? '';
  return `${media.ID}${extension}`;
}

/** File name of an image in the uploads folder: the original svg, or the best available scaled webp */
export function getImageFileName(image: CmsImage, requestedSize: CmsImagesSize): string {
  if (isSvgImage(image)) {
    return `${image.ID}.svg`;
  }
  return `${image.ID}_${getLargestAvailableImageSize(requestedSize, image)}.webp`;
}

/**
 * Path of an image in the uploads folder, with its last change as version query (?v=...).
 * Edited images keep their file names, so the version makes browsers load the new file,
 * while the backend can let browsers cache versioned files for a long time.
 */
export function getImagePath(image: CmsImage, requestedSize: CmsImagesSize): string {
  const version = image.UpdatedAt ? new Date(image.UpdatedAt).getTime() : NaN;
  const fileName = getImageFileName(image, requestedSize);
  return isNaN(version) ? fileName : `${fileName}?v=${version}`;
}

/** Width each size is scaled to on upload; smaller images keep their width in their largest size. */
export const imageSizeWidths: Record<CmsImagesSize, number> = {
  thumbnail: 150,
  small: 320,
  medium: 640,
  large: 1280,
  xlarge: 2560,
};

/**
 * Pixel size of the file getImagePath returns for this size, for the width and height attributes
 * that let browsers reserve the space of an image before it is loaded. Undefined if the size is unknown.
 */
export function getImageDimensions(image: CmsImage, requestedSize: CmsImagesSize): { width: number, height: number } | undefined {
  if (!image.Width || !image.Height) return undefined;
  if (isSvgImage(image)) return { width: image.Width, height: image.Height };
  const width = Math.min(imageSizeWidths[getLargestAvailableImageSize(requestedSize, image)], image.Width);
  return { width, height: Math.ceil(width * image.Height / image.Width) };
}

/** Sizes from smallest to largest */
export const imageSizeOrder: readonly CmsImagesSize[] = ['thumbnail', 'small', 'medium', 'large', 'xlarge'];

export function getLargestAvailableImageSize(requestedSize: CmsImagesSize, image: CmsImage): CmsImagesSize {
  const requestedIndex = imageSizeOrder.indexOf(requestedSize);
  const availableIndex = imageSizeOrder.indexOf(image.LargestAvailableSize);

  if (availableIndex <= requestedIndex) {
    return image.LargestAvailableSize;
  } else {
    return imageSizeOrder[requestedIndex];
  }
}