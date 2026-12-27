import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, model, OnDestroy, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TagsManagerComponent } from '@app/editor/tags-manager/tags-manager.component';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { CheckboxInputComponent } from '@app/forms/checkbox-input/checkbox-input.component';
import { LoaderService } from '@app/layout/loader/loader.service';
import { pickFiles } from '@app/media-library/pick-files';
import { AlertService } from '@app/services/alert.service';
import { AnimalService } from '@app/services/animal.service';
import { AskSaveService } from '@app/services/ask-save.service';
import { CmsRequestService } from '@app/services/cms-request.service';
import { ImageConverterService } from '@app/services/image-converter.service';
import { FinishableDialog, ModalService } from '@app/services/modal.service';
import { TagsService } from '@app/services/tags.service';
import { CmsImageDirective } from '@app/ui/cms-image.directive';
import { ExplainedButtonComponent } from '@app/ui/explained-button/explained-button.component';
import { TagComponent } from '@app/ui/tag/tag.component';
import { NgOptionComponent, NgSelectComponent } from '@ng-select/ng-select';
import { firstValueFrom, lastValueFrom } from 'rxjs';
import { CmsImage, CmsImagesSize } from 'sheltify-lib/cms-types';
import { getNonImageFileName, isSvgImage } from 'sheltify-lib/image-utils';
import { getImageFormatUrl } from '@app/services/article-renderer';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { IS_READONLY, provideReadonlyWithout } from '@app/services/readonly';
import { ImageAdjustDialogComponent } from '@app/media-library/image-editor/image-adjust-dialog/image-adjust-dialog.component';

/** The entries with the given IDs. Those assigned before are kept while the available ones aren't loaded yet. */
function selectedEntries<T extends { ID: string }>(ids: string[], available: T[], assigned: T[] | null): T[] {
  return ids
    .map(id => available.find(entry => entry.ID === id) ?? assigned?.find(entry => entry.ID === id))
    .filter(entry => entry !== undefined);
}

@Component({
  selector: 'app-image-editor',
  imports: [
    CmsImageDirective,
    DatePipe,
    TagComponent,
    TextInputComponent,
    CheckboxInputComponent,
    NgOptionComponent,
    NgSelectComponent,
    FormsModule,
    ExplainedButtonComponent,
    BtIconComponent,
  ],
  providers: [provideReadonlyWithout('MEDIA')],
  templateUrl: './image-editor.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './image-editor.component.scss'
})
export class ImageEditorComponent extends FinishableDialog<CmsImage> implements OnInit, OnDestroy {
  readonly isReadonly = inject(IS_READONLY);
  tagsService = inject(TagsService);
  animalService = inject(AnimalService);
  private cmsRequestSv = inject(CmsRequestService);
  private modalService = inject(ModalService);
  private loaderService = inject(LoaderService);
  private imageConverterService = inject(ImageConverterService);
  private alertService = inject(AlertService);
  protected askSaveService = inject(AskSaveService);
  private destroyRef = inject(DestroyRef);

  openedAsModalImage?: CmsImage;
  // Unset until bound, or until ngOnInit takes openedAsModalImage when opened as a dialog.
  image = model<CmsImage>(undefined as unknown as CmsImage);
  selectedTags = signal<string[]>([]);
  selectedAnimals = signal<string[]>([]);
  showFullscreenImg = signal(false);

  editedImage = output<CmsImage>();

  editFocusMode = false;

  private static readonly AUTOSAVE_DELAY_MS = 1000;
  /** Set while changes wait for the debounced auto-save. */
  private autoSaveTimer?: ReturnType<typeof setTimeout>;
  private savingMedia = false;
  private destroyed = false;
  readonly saveState = signal<'idle' | 'pending' | 'saving' | 'saved' | 'error'>('idle');

  constructor() {
    super();
    effect(() => {
      const img = this.image();
      if (img) {
        this.selectedTags.set((img.MediaTags ?? []).map(tag => tag.ID));
        this.selectedAnimals.set((img.TaggedAnimals ?? []).map(animal => animal.ID));
      }
    });
  }

  async ngOnInit() {
    if (!this.isModal) {
      this.askSaveService.registerSaveHandler(() => this.updateMedia(), this.destroyRef, true);
    }
    if (this.openedAsModalImage) await this.loadModalImage(this.openedAsModalImage);
  }

  override ngOnDestroy() {
    this.destroyed = true;
    if (this.autoSaveTimer !== undefined) {
      const id = this.image().ID;
      this.updateMedia().then(saved => {
        if (saved && !this.isModal) this.askSaveService.cleanId(id);
      });
    }
    super.ngOnDestroy();
  }

  /** The image may be an outdated copy saved in an article. Saving it as it is would undo later changes. */
  private async loadModalImage(image: CmsImage) {
    this.tagsService.updateAvailableTags();
    try {
      const current = await firstValueFrom(this.cmsRequestSv.getMediaById(image.ID));
      if (!current) {
        this.alertService.openAlert('Bild nicht gefunden', 'Dieses Bild wurde in der Mediathek gelöscht.');
        this.cancel();
        return;
      }
      this.image.set(Object.assign(image, current));
    } catch {
      this.cancel();
    }
  }

  async close() {
    if (this.autoSaveTimer !== undefined && !await this.updateMedia()) return;
    this.finishWith(this.image());
  }

  /** The opened object belongs to an article or entry, which has to show and save the changes as well. */
  private syncOpenedImage() {
    if (this.openedAsModalImage) Object.assign(this.openedAsModalImage, this.image());
  }

  /** Saves the pending changes, through the AskSaveService when this editor is registered with it. */
  private saveNow(): Promise<boolean> {
    return this.isModal ? this.updateMedia() : this.askSaveService.save();
  }

  private scheduleAutoSave() {
    clearTimeout(this.autoSaveTimer);
    this.autoSaveTimer = setTimeout(() => this.autoSave(), ImageEditorComponent.AUTOSAVE_DELAY_MS);
  }

  private async autoSave() {
    if (this.savingMedia || this.askSaveService.saving()) {
      this.scheduleAutoSave();
      return;
    }
    await this.saveNow();
  }

  async updateMedia(): Promise<boolean> {
    if (this.isReadonly()) return true;
    clearTimeout(this.autoSaveTimer);
    this.autoSaveTimer = undefined;
    this.savingMedia = true;
    this.saveState.set('saving');
    const img = this.image();
    img.MediaTags = selectedEntries(this.selectedTags(), this.tagsService.availableTags(), img.MediaTags);
    img.TaggedAnimals = selectedEntries(this.selectedAnimals(), this.animalService.animals(), img.TaggedAnimals);
    try {
      const editedImage = await this.cmsRequestSv.updateMedia(img, true);
      img.UpdatedAt = editedImage.UpdatedAt;
      this.syncOpenedImage();
      // Changes made while saving are still on the old object and would be lost if it got replaced now.
      if (this.autoSaveTimer === undefined) {
        this.saveState.set('saved');
        if (!this.destroyed) this.editedImage.emit(editedImage);
      }
      return true;
    } catch {
      this.saveState.set('error');
      return false;
    } finally {
      this.savingMedia = false;
    }
  }

  markDirty() {
    if (this.isReadonly()) return;
    if (!this.isModal) this.askSaveService.markDirty(this.image().ID);
    this.saveState.set('pending');
    this.scheduleAutoSave();
  }

  editFocusPoint() {
    this.editFocusMode = true;
  }

  setFocusPointOrFullscreen(event: MouseEvent) {
    if (!this.editFocusMode) {
      this.showFullscreenImg.set(true);
      return;
    }
    const rect = (event.target as HTMLElement).getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    this.editFocusMode = false;
    this.image().FocusX = x;
    this.image().FocusY = y;
    this.markDirty();
  }

  isSvgImage = isSvgImage;

  nonImageUrl(media: CmsImage): string {
    return `${CmsRequestService.publicApiUrl}uploads/${getNonImageFileName(media)}`;
  }

  getSizeString(size: CmsImagesSize): string {
    return new Map<CmsImagesSize, string>([
      ['thumbnail', 'winzig'],
      ['small', 'klein'],
      ['medium', 'mittel'],
      ['large', 'groß'],
      ['xlarge', 'extragroß'],
    ]).get(size)!;
  }

  async editTags() {
    await this.saveNow(); //Workaround for selectedTags resetting to the medias tags when the availableTags are updated
    this.modalService.open(TagsManagerComponent)
  }

  async replaceImage() {
    let message = 'WICHTIG!!!!: Das Bild wird dann an ALLEN Stellen, an denen es auftaucht durch ein anderes ersetzt.';
    if (this.isModal) {
      message += ' Um das Bild nur HIER zu ersetzen, muss es entfernt und ein Neues ausgewählt werden.'
    }
    const answer = await this.alertService.openAlert('Bild wirklich ersetzen?', message, ['abbrechen', 'ok'])
    if (answer != 'ok') {
      return;
    }

    const files = await pickFiles({ accept: 'image/*' });
    if (files) await this.onFilesDropped(files);
  }

  /** Rotates the stored image files by 90°, clockwise for 1 and counterclockwise for -1 */
  rotateImage(quarterTurn: 1 | -1) {
    return this.transformStoredImage(
      { loader: 'Bild drehen...', error: 'Das Bild konnte nicht gedreht werden.', done: 'gedreht' },
      (blob, fileName) => this.imageConverterService.rotate(blob, quarterTurn, fileName),
      (x, y) => quarterTurn === 1 ? [1 - y, x] : [y, 1 - x],
    );
  }

  async openAdjustDialog() {
    const edit = await this.modalService.openFinishable(ImageAdjustDialogComponent, { image: this.image() }, 'modal-lg', true);
    if (!edit) return;
    const { crop, adjustments } = edit;
    await this.transformStoredImage(
      { loader: 'Bild bearbeiten...', error: 'Das Bild konnte nicht bearbeitet werden.', done: 'bearbeitet' },
      (blob, fileName) => this.imageConverterService.cropAndAdjust(blob, crop, adjustments, fileName),
      (x, y) => {
        const cropX = (x - crop.x) / crop.width;
        const cropY = (y - crop.y) / crop.height;
        const insideCrop = cropX >= 0 && cropX <= 1 && cropY >= 0 && cropY <= 1;
        return insideCrop ? [cropX, cropY] : [0.5, 0.5];
      },
    );
  }

  /** Replaces the stored image files with a transformed version and moves the focus point along. */
  private async transformStoredImage(
    texts: { loader: string, error: string, done: string },
    transform: (blob: Blob, fileName: string) => Promise<File>,
    mapFocusPoint: (x: number, y: number) => [number, number],
  ) {
    this.loaderService.setLoading(texts.loader);
    try {
      const img = this.image();
      const response = await fetch(getImageFormatUrl(img, img.LargestAvailableSize), { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`Bild konnte nicht geladen werden (${response.status})`);
      }
      const transformed = await transform(await response.blob(), img.OriginalFileName);
      const scaledImages = await this.imageConverterService.prepareUpload(transformed, true);
      const replaced = await lastValueFrom(this.cmsRequestSv.replaceScaledImage(scaledImages, img.ID));

      [img.FocusX, img.FocusY] = mapFocusPoint(img.FocusX, img.FocusY);
      img.LargestAvailableSize = replaced.LargestAvailableSize;
      this.editFocusMode = false;

      const saved = await this.saveNow();
      if (!saved) {
        this.alertService.openAlert('Fehler', `Das Bild wurde ${texts.done}, der Fokuspunkt konnte aber nicht gespeichert werden.`);
      }
      this.image.set({ ...img });
    } catch (error) {
      console.error(error);
      this.alertService.openAlert('Fehler', texts.error);
    } finally {
      this.loaderService.unsetLoading(texts.loader);
    }
  }

  async onFilesDropped(files: FileList) {
    this.loaderService.setLoading('Bilder hochladen...');
    const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/svg+xml"]);

    try {
      if (imageTypes.has(files[0].type)) {
        const scaledImages = await this.imageConverterService.prepareUpload(files[0]);
        const { OriginalFileName, LargestAvailableSize, Width, Height, UpdatedAt } =
          await lastValueFrom(this.cmsRequestSv.replaceScaledImage(scaledImages, this.image().ID, files[0].name));
        const image = { ...this.image(), OriginalFileName, LargestAvailableSize, Width, Height, UpdatedAt };
        this.image.set(image);
        this.syncOpenedImage();
        this.editedImage.emit(image);
      } else {
        this.alertService.openAlert("Falsches Dateiformat", "Nur JPG, PNG, WEBP und SVG Bilder werden unterstützt");
      }
    } catch (error) {
      console.error(error);
      this.alertService.openAlert('Fehler', 'Das Bild konnte nicht ersetzt werden.');
    } finally {
      this.loaderService.unsetLoading('Bilder hochladen...');
    }
  }
}
