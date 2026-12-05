import { Service, signal } from '@angular/core';
import { isSvgFileName } from 'sheltify-lib/image-utils';

@Service()
export class ImageConverterService {


  private sizes: [string, number][] = [
    ["thumbnail", 150],
    ["small", 320],
    ["medium", 640],
    ["large", 1280],
    ["xlarge", 1920],
  ];

  /** Files to upload for an image: svgs are uploaded unconverted, other images as scaled webps */
  async prepareUpload(image: File, keepFullResolution = false): Promise<{size: string, blob: Blob}[]> {
    if (this.isSvg(image)) {
      return [{size: 'svg', blob: image}];
    }
    return this.generateAllSizes(image, keepFullResolution);
  }

  /** Images the browser can decode and therefore upload as scaled webps or svg; all other files are uploaded unchanged */
  isConvertibleImage(file: File): boolean {
    return this.isSvg(file)
      || ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/bmp'].includes(file.type);
  }

  isSvg(file: File): boolean {
    // must match the backend, which identifies svgs by their file name
    return isSvgFileName(file.name);
  }

  /** Rotates an image by 90° per quarter turn, clockwise for positive values. Returned as lossless png. */
  async rotate(image: Blob, quarterTurns: number, fileName: string): Promise<File> {
    const img = await this.loadImage(image, fileName);
    const turns = ((quarterTurns % 4) + 4) % 4;
    const swapSides = turns % 2 === 1;

    const canvas = document.createElement('canvas');
    canvas.width = swapSides ? img.height : img.width;
    canvas.height = swapSides ? img.width : img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to obtain 2D rendering context.');
    }

    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(turns * Math.PI / 2);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(b => b ? resolve(b) : reject(new Error('Failed to encode rotated image.')), 'image/png');
    });
    return new File([blob], fileName, { type: 'image/png' });
  }

  private async loadImage(image: Blob, name: string): Promise<HTMLImageElement> {
    const img = new Image();
    const url = URL.createObjectURL(image);
    img.src = url;
    try {
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error(`Unable to decode image: ${name}`));
      });
    } finally {
      URL.revokeObjectURL(url);
    }
    return img;
  }

  /**
   * Scales the image to every size up to its width. With keepFullResolution, the largest size keeps the full
   * image width even below the size's nominal width, so no pixels are lost (used when re-encoding stored images).
   */
  async generateAllSizes(image: File, keepFullResolution = false) {
    const img = await this.loadImage(image, image.name);

    let largestAvailableSize = "thumbnail";
    for (const size of this.sizes) {
      if (img.width >= size[1]) {
        largestAvailableSize = size[0];
      }
    }

    console.log("START GENERATING SIZES FOR IMG", image.name);
    const images: {size: string, blob: Blob}[] = [];
    for (const size of this.sizes) {
    console.log("GENERATED SIZE", size);
      const width = keepFullResolution ? Math.min(size[1], img.width) : size[1];
      images.push({size: size[0], blob: await this.toScaledWebP(img, width)});
      const isLargest = keepFullResolution ? size[1] >= img.width : size[0] == largestAvailableSize;
      if (isLargest) break;
    }
    return images;
  }

  async toScaledWebP(
    img: HTMLImageElement,
    width: number): Promise<Blob> {
    try {

      // Create a canvas element to draw the image
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        throw new Error("Unable to obtain 2D rendering context.");
      }

      const aspectRatio = img.height / img.width

      // Set the canvas dimensions to match the image dimensions
      canvas.width = width;
      canvas.height = Math.ceil(width * aspectRatio);

      // Draw the image on the canvas
      ctx.drawImage(img, 0, 0, width, Math.ceil(width * aspectRatio));

      // Convert the canvas content to a WebP Blob
      const webpBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error("Failed to convert to WebP format."));
            }
          },
          "image/webp",
          0.85
        );
      });

      return webpBlob;
    } catch (error) {
      throw error;
    }
  }
}

