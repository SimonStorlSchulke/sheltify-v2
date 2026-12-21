import { getImageFormatUrl } from '@app/services/article-renderer';
import { createZip, downloadBlob, ZipEntry } from '@app/services/zip';
import pLimit from 'p-limit';
import { CmsImage } from 'sheltify-lib/cms-types';
import { isSvgImage } from 'sheltify-lib/image-utils';

/** File name in the zip: the original name with the extension of the stored file, numbered if it is taken. */
export function zipFileName(image: CmsImage, takenNames: Set<string>): string {
  const extension = isSvgImage(image) ? '.svg' : '.webp';
  const baseName = (image.OriginalFileName ?? '')
    .replace(/\.[^.]*$/, '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim() || image.ID;
  let name = baseName + extension;
  for (let i = 2; takenNames.has(name.toLowerCase()); i++) {
    name = `${baseName} (${i})${extension}`;
  }
  takenNames.add(name.toLowerCase());
  return name;
}

/** Name for a downloaded file, without characters that are not allowed in file names. */
export function safeFileName(name: string, fallback: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').trim() || fallback;
}

/**
 * Downloads the images in the largest stored size (or the svg) as a zip. Non-image files are left out.
 * @returns the images that could not be loaded
 */
export async function downloadImagesAsZip(media: CmsImage[], zipName: string): Promise<CmsImage[]> {
  const images = media.filter(image => !image.NonImage);
  const limit = pLimit(4);
  const failed: CmsImage[] = [];
  const loaded = await Promise.all(images.map(image => limit(async () => {
    try {
      const response = await fetch(getImageFormatUrl(image, 'xlarge'));
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return { image, data: new Uint8Array(await response.arrayBuffer()) };
    } catch {
      failed.push(image);
      return undefined;
    }
  })));

  const takenNames = new Set<string>();
  const entries: ZipEntry[] = loaded
    .filter(file => file !== undefined)
    .map(file => ({ name: zipFileName(file.image, takenNames), data: file.data }));

  if (entries.length > 0) downloadBlob(createZip(entries), zipName);
  return failed;
}
