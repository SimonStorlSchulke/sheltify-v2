import { Service } from '@angular/core';
import { imageSizeWidths, isSvgFileName } from 'sheltify-lib/image-utils';
import { applyAdjustments, CropRect, hasAdjustments, ImageAdjustments } from '@app/services/image-adjustments';

const WEBP_QUALITY = 0.85;

@Service()
export class ImageConverterService {

  private sizes = Object.entries(imageSizeWidths);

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

  /** Crops an image and applies color adjustments. Returned as lossless png. */
  async cropAndAdjust(image: Blob, crop: CropRect, adjustments: ImageAdjustments, fileName: string): Promise<File> {
    const img = await this.loadImage(image, fileName);
    const sx = Math.round(crop.x * img.width);
    const sy = Math.round(crop.y * img.height);
    const width = Math.max(1, Math.min(img.width - sx, Math.round(crop.width * img.width)));
    const height = Math.max(1, Math.min(img.height - sy, Math.round(crop.height * img.height)));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Unable to obtain 2D rendering context.');
    }
    ctx.drawImage(img, sx, sy, width, height, 0, 0, width, height);

    if (hasAdjustments(adjustments)) {
      const imageData = ctx.getImageData(0, 0, width, height);
      applyAdjustments(imageData, adjustments);
      ctx.putImageData(imageData, 0, 0);
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(b => b ? resolve(b) : reject(new Error('Failed to encode edited image.')), 'image/png');
    });
    return new File([blob], fileName, { type: 'image/png' });
  }

  async loadImage(image: Blob, name: string): Promise<HTMLImageElement> {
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

  async toScaledWebP(img: HTMLImageElement, width: number): Promise<Blob> {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Unable to obtain 2D rendering context.");
    }

    canvas.width = width;
    canvas.height = Math.ceil(width * img.height / img.width);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    if (!this.canEncodeWebpNatively()) {
      return this.encodeWebpWithWasm(ctx.getImageData(0, 0, canvas.width, canvas.height));
    }

    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        blob => blob?.type === "image/webp" ? resolve(blob) : reject(new Error("Failed to convert to WebP format.")),
        "image/webp",
        WEBP_QUALITY,
      );
    });
  }

  private nativeWebpEncoding?: boolean;

  /** Safari cannot encode webp and silently returns png instead */
  private canEncodeWebpNatively(): boolean {
    if (this.nativeWebpEncoding === undefined) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      this.nativeWebpEncoding = canvas.toDataURL("image/webp").startsWith("data:image/webp");
    }
    return this.nativeWebpEncoding;
  }

  private wasmEncoder?: Promise<typeof import("@jsquash/webp/encode.js").default>;

  /** The wasm files are copied to jsquash-webp/ by the asset config in angular.json */
  private async encodeWebpWithWasm(imageData: ImageData): Promise<Blob> {
    this.wasmEncoder ??= import("@jsquash/webp/encode.js").then(async ({ default: encode, init }) => {
      await init({ locateFile: (path: string) => new URL('jsquash-webp/' + path, document.baseURI).href });
      return encode;
    }).catch(error => {
      this.wasmEncoder = undefined;
      throw error;
    });
    const encode = await this.wasmEncoder;
    const buffer = await encode(imageData, { quality: WEBP_QUALITY * 100 });
    return new Blob([buffer], { type: "image/webp" });
  }
}
