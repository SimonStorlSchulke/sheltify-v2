import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { getImageFormatUrl } from '@app/services/article-renderer';
import {
  applyAdjustments,
  CropRect,
  fullCrop,
  hasAdjustments,
  ImageAdjustments,
  isFullCrop,
  noAdjustments,
} from '@app/services/image-adjustments';
import { ImageConverterService } from '@app/services/image-converter.service';
import { FinishableDialog } from '@app/services/modal.service';
import { CmsImage } from 'sheltify-lib/cms-types';

export interface ImageEdit {
  crop: CropRect;
  adjustments: ImageAdjustments;
}

type Handle = 'move' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

interface Drag {
  handle: Handle;
  startX: number;
  startY: number;
  startCrop: CropRect;
  previousCrop: CropRect;
  stageRect: DOMRect;
}

const PREVIEW_MAX_SIZE = 1200;
const MIN_CROP_SIZE = 0.02;

/** Which edges a handle moves: -1 the left/top edge, 1 the right/bottom edge, 0 none. */
const handleEdges: Record<Exclude<Handle, 'move'>, [number, number]> = {
  n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0], nw: [-1, -1],
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

@Component({
  selector: 'app-image-adjust-dialog',
  templateUrl: './image-adjust-dialog.component.html',
  styleUrl: './image-adjust-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class ImageAdjustDialogComponent extends FinishableDialog<ImageEdit> implements OnInit {
  private imageConverter = inject(ImageConverterService);
  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private stage = viewChild.required<ElementRef<HTMLElement>>('stage');

  image!: CmsImage;

  readonly sliders: { key: keyof ImageAdjustments, label: string }[] = [
    { key: 'brightness', label: 'Helligkeit' },
    { key: 'contrast', label: 'Kontrast' },
    { key: 'vibrance', label: 'Dynamik' },
    { key: 'temperature', label: 'Farbtemperatur' },
  ];

  readonly ratios: { label: string, value: number | null }[] = [
    { label: 'Frei', value: null },
    { label: '1:1', value: 1 },
    { label: '4:3', value: 4 / 3 },
    { label: '3:2', value: 3 / 2 },
    { label: '16:9', value: 16 / 9 },
    { label: '3:4', value: 3 / 4 },
    { label: '2:3', value: 2 / 3 },
  ];

  readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  readonly adjustments = signal<ImageAdjustments>({ ...noAdjustments });
  readonly crop = signal<CropRect>({ ...fullCrop });
  readonly ratio = signal<number | null>(null);
  readonly showOriginal = signal(false);
  readonly dragging = signal(false);
  private readonly naturalSize = signal({ width: 0, height: 0 });

  readonly cropPixelSize = computed(() => {
    const { width, height } = this.naturalSize();
    const crop = this.crop();
    return { width: Math.round(crop.width * width), height: Math.round(crop.height * height) };
  });

  readonly hasChanges = computed(() => hasAdjustments(this.adjustments()) || !isFullCrop(this.crop()));

  private previewData?: ImageData;
  private renderFrame?: number;
  private drag?: Drag;

  constructor() {
    super();
    effect(() => {
      const adjustments = this.showOriginal() ? noAdjustments : this.adjustments();
      if (this.state() === 'ready') this.scheduleRender(adjustments);
    });
  }

  async ngOnInit() {
    try {
      const response = await fetch(getImageFormatUrl(this.image, this.image.LargestAvailableSize), { cache: 'no-store' });
      if (!response.ok) throw new Error(`Bild konnte nicht geladen werden (${response.status})`);
      const img = await this.imageConverter.loadImage(await response.blob(), this.image.OriginalFileName);
      this.naturalSize.set({ width: img.width, height: img.height });

      const scale = Math.min(1, PREVIEW_MAX_SIZE / Math.max(img.width, img.height));
      const canvas = this.canvas().nativeElement;
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      this.previewData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      this.state.set('ready');
    } catch (error) {
      console.error(error);
      this.state.set('error');
    }
  }

  override ngOnDestroy() {
    if (this.renderFrame !== undefined) cancelAnimationFrame(this.renderFrame);
    super.ngOnDestroy();
  }

  private scheduleRender(adjustments: ImageAdjustments) {
    if (this.renderFrame !== undefined) cancelAnimationFrame(this.renderFrame);
    this.renderFrame = requestAnimationFrame(() => {
      this.renderFrame = undefined;
      if (!this.previewData) return;
      const data = new ImageData(new Uint8ClampedArray(this.previewData.data), this.previewData.width, this.previewData.height);
      applyAdjustments(data, adjustments);
      this.canvas().nativeElement.getContext('2d')!.putImageData(data, 0, 0);
    });
  }

  setAdjustment(key: keyof ImageAdjustments, value: number | string) {
    this.adjustments.update(adjustments => ({ ...adjustments, [key]: Number(value) }));
  }

  resetAll() {
    this.adjustments.set({ ...noAdjustments });
    this.crop.set({ ...fullCrop });
    this.ratio.set(null);
  }

  /** Fits the largest crop with the ratio into the current crop, centered on it. */
  setRatio(ratio: number | null) {
    this.ratio.set(ratio);
    if (ratio === null) return;
    const crop = this.crop();
    const normalizedRatio = this.normalizedRatio(ratio);
    let width = crop.width;
    let height = width / normalizedRatio;
    if (height > crop.height) {
      height = crop.height;
      width = height * normalizedRatio;
    }
    this.crop.set({
      x: crop.x + (crop.width - width) / 2,
      y: crop.y + (crop.height - height) / 2,
      width,
      height,
    });
  }

  /** Width per height in coordinates relative to the image size */
  private normalizedRatio(ratio: number): number {
    const { width, height } = this.naturalSize();
    return ratio * height / width;
  }

  startDrag(event: PointerEvent, handle: Handle | 'new') {
    if (event.button !== 0 || this.state() !== 'ready') return;
    event.preventDefault();
    event.stopPropagation();
    (event.target as Element).setPointerCapture(event.pointerId);

    const stageRect = this.stage().nativeElement.getBoundingClientRect();
    const startX = clamp01((event.clientX - stageRect.left) / stageRect.width);
    const startY = clamp01((event.clientY - stageRect.top) / stageRect.height);
    const previousCrop = this.crop();
    const startCrop = handle === 'new' ? { x: startX, y: startY, width: 0, height: 0 } : previousCrop;
    this.drag = { handle: handle === 'new' ? 'se' : handle, startX, startY, startCrop, previousCrop, stageRect };
    this.dragging.set(true);
  }

  onDrag(event: PointerEvent) {
    const drag = this.drag;
    if (!drag) return;
    const { stageRect, startCrop: c } = drag;
    const px = clamp01((event.clientX - stageRect.left) / stageRect.width);
    const py = clamp01((event.clientY - stageRect.top) / stageRect.height);

    if (drag.handle === 'move') {
      this.crop.set({
        ...c,
        x: Math.min(1 - c.width, Math.max(0, c.x + px - drag.startX)),
        y: Math.min(1 - c.height, Math.max(0, c.y + py - drag.startY)),
      });
      return;
    }

    const [hx, hy] = handleEdges[drag.handle];
    const ratio = this.ratio();
    if (ratio !== null && hx !== 0 && hy !== 0) {
      this.crop.set(this.ratioCrop(c, hx, hy, px, py, this.normalizedRatio(ratio)));
      return;
    }

    let x1 = c.x, x2 = c.x + c.width, y1 = c.y, y2 = c.y + c.height;
    if (hx === -1) x1 = px;
    if (hx === 1) x2 = px;
    if (hy === -1) y1 = py;
    if (hy === 1) y2 = py;
    this.crop.set({ x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) });
  }

  /** Crop spanned from the corner opposite the dragged one to the pointer, keeping the ratio and the image bounds */
  private ratioCrop(c: CropRect, hx: number, hy: number, px: number, py: number, ratio: number): CropRect {
    const anchorX = hx === -1 ? c.x + c.width : c.x;
    const anchorY = hy === -1 ? c.y + c.height : c.y;
    const dx = px - anchorX;
    const dy = py - anchorY;
    let width = Math.abs(dx);
    let height = Math.abs(dy);
    if (width / ratio > height) height = width / ratio; else width = height * ratio;

    const maxWidth = dx >= 0 ? 1 - anchorX : anchorX;
    const maxHeight = dy >= 0 ? 1 - anchorY : anchorY;
    if (width > maxWidth) {
      width = maxWidth;
      height = width / ratio;
    }
    if (height > maxHeight) {
      height = maxHeight;
      width = height * ratio;
    }
    return {
      x: dx >= 0 ? anchorX : anchorX - width,
      y: dy >= 0 ? anchorY : anchorY - height,
      width,
      height,
    };
  }

  endDrag() {
    if (!this.drag) return;
    const crop = this.crop();
    if (crop.width < MIN_CROP_SIZE || crop.height < MIN_CROP_SIZE) {
      this.crop.set(this.drag.previousCrop);
    }
    this.drag = undefined;
    this.dragging.set(false);
  }

  apply() {
    this.finishWith({ crop: this.crop(), adjustments: this.adjustments() });
  }
}
