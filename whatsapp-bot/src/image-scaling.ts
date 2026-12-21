import sharp from 'sharp';
import { imageSizeWidths } from '../../sheltify-lib/image-utils.ts';
import type { CmsImagesSize } from '../../sheltify-lib/cms-types.ts';

export type ScaledImage = { size: CmsImagesSize, data: Buffer };

const WEBP_QUALITY = 85;

/**
 * The scaled webps the backend expects, like the admin creates them on upload: every size up to the largest one
 * the image is at least as wide as. The image is turned upright according to its EXIF orientation first.
 */
export async function scaleImage(input: Buffer): Promise<ScaledImage[]> {
  const upright = await sharp(input).rotate().toBuffer({ resolveWithObject: true });
  const width = upright.info.width;

  const sizes = Object.entries(imageSizeWidths) as [CmsImagesSize, number][];
  let largestAvailableSize: CmsImagesSize = 'thumbnail';
  for (const [size, sizeWidth] of sizes) {
    if (width >= sizeWidth) {
      largestAvailableSize = size;
    }
  }

  const images: ScaledImage[] = [];
  for (const [size, sizeWidth] of sizes) {
    const data = await sharp(upright.data).resize({ width: sizeWidth }).webp({ quality: WEBP_QUALITY }).toBuffer();
    images.push({ size, data });
    if (size === largestAvailableSize) {
      break;
    }
  }
  return images;
}
