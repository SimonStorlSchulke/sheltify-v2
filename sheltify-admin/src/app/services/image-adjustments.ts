/** Each value ranges from -100 to 100, 0 leaves the image unchanged. */
export interface ImageAdjustments {
  brightness: number;
  contrast: number;
  vibrance: number;
  temperature: number;
}

/** Section of an image, relative to its width and height (0 to 1). */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const noAdjustments: ImageAdjustments = { brightness: 0, contrast: 0, vibrance: 0, temperature: 0 };

export const fullCrop: CropRect = { x: 0, y: 0, width: 1, height: 1 };

export function hasAdjustments(adjustments: ImageAdjustments): boolean {
  return Object.values(adjustments).some(value => value !== 0);
}

export function isFullCrop(crop: CropRect): boolean {
  return crop.x <= 0 && crop.y <= 0 && crop.width >= 1 && crop.height >= 1;
}

/**
 * Brightness is a gamma curve, so black and white stay as they are. Contrast scales the distance to mid grey.
 * Vibrance changes the saturation, raising it mostly for dull colors. Temperature shifts between blue and orange.
 */
export function applyAdjustments(imageData: ImageData, adjustments: ImageAdjustments) {
  if (!hasAdjustments(adjustments)) return;

  const { brightness, contrast, vibrance, temperature } = adjustments;
  const gamma = Math.pow(2, -brightness / 100);
  const contrastFactor = Math.pow(2, contrast / 100);
  const warmth = temperature / 100;
  const redFactor = 1 + warmth * 0.2;
  const greenFactor = 1 + warmth * 0.05;
  const blueFactor = 1 - warmth * 0.2;

  const tone = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const brightened = 255 * Math.pow(i / 255, gamma);
    tone[i] = (brightened - 128) * contrastFactor + 128;
  }
  const toneAt = (value: number) => tone[value < 0 ? 0 : value > 255 ? 255 : Math.round(value)];

  const vibranceAmount = vibrance / 100;
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    let r = toneAt(data[i] * redFactor);
    let g = toneAt(data[i + 1] * greenFactor);
    let b = toneAt(data[i + 2] * blueFactor);

    if (vibranceAmount !== 0) {
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const saturation = max > 0 ? (max - min) / max : 0;
      const weight = vibranceAmount > 0 ? 1 - saturation : 1;
      const factor = 1 + vibranceAmount * weight;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      r = luma + (r - luma) * factor;
      g = luma + (g - luma) * factor;
      b = luma + (b - luma) * factor;
    }

    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}
