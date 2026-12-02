import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, model, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TagsManagerComponent } from '@app/editor/tags-manager/tags-manager.component';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { LoaderService } from '@app/layout/loader/loader.service';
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
import { lastValueFrom } from 'rxjs';
import { CmsImage, CmsImagesSize } from 'sheltify-lib/cms-types';
import { isSvgImage } from 'sheltify-lib/image-utils';
import { getImageFormatUrl } from '@app/services/article-renderer';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { AuthService } from '@app/services/auth.service';

@Component({
  selector: 'app-image-editor',
  imports: [
    CmsImageDirective,
    DatePipe,
    TagComponent,
    TextInputComponent,
    NgOptionComponent,
    NgSelectComponent,
    FormsModule,
    ExplainedButtonComponent,
    BtIconComponent,
  ],
  templateUrl: './image-editor.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './image-editor.component.scss'
})
export class ImageEditorComponent extends FinishableDialog<CmsImage> implements OnInit {
  readonly isReadonly = inject(AuthService).isReadonly;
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

  constructor() {
    super();
    effect(() => {
      const img = this.image();
      if (this.image()) {
        this.selectedTags.set(img.MediaTags.map(tag => tag.ID));
        this.selectedAnimals.set(img.TaggedAnimals.map(animal => animal.Name));
      }
    });
  }

  async ngOnInit() {
    if (!this.isModal) {
      this.askSaveService.registerSaveHandler(() => this.updateMedia(), this.destroyRef);
    }
    await this.setModalImage();
    this.selectedTags.set(this.image().MediaTags.map(tag => tag.ID));
  }

  private async setModalImage() {
    if (this.openedAsModalImage) {
      this.image.set(this.openedAsModalImage);
      await this.tagsService.updateAvailableTags();
      await this.updateMedia();
    }
  }

  async save() {
    if (this.isModal) {
      if (await this.updateMedia()) this.finishWith(this.image());
    } else {
      await this.askSaveService.save();
    }
  }

  async updateMedia(): Promise<boolean> {
    const img = this.image();
    img.MediaTags = this.tagsService.availableTags().filter(tag => this.selectedTags().includes(tag.ID));
    img.TaggedAnimals = this.animalService.animals().filter(animal => this.selectedAnimals().includes(animal.Name));
    try {
      const editedImage = await this.cmsRequestSv.updateMedia(img);
      if (editedImage) {
        this.editedImage.emit(editedImage)
      }
      return true;
    } catch {
      return false;
    }
  }

  markDirty() {
    if (!this.isModal) this.askSaveService.markDirty();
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
    await this.updateMedia(); //Workaround for selectedTags resetting to the medias tags when the availableTags are updated
    this.modalService.open(TagsManagerComponent)
  }

  async replaceImage() {
    let message = 'Das Bild wird dann an ALLEN Stellen, an denen es auftaucht durch ein anderes ersetzt.';
    if(this.isModal) {
      message += ' Um das Bild nur HIER zu ersetzen, muss es entfernt und ein Neues ausgewählt werden.'
    }
    const answer = await this.alertService.openAlert('Bild wirklich ersetzen?', message, ['abbrechen', 'ok'])
    if(answer != 'ok') {
      return;
    }

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.multiple = true;
    fileInput.click();
    fileInput.onchange = () => this.onFilesDropped(fileInput.files!);
  }

  /** Rotates the stored image files by 90°, clockwise for 1 and counterclockwise for -1 */
  async rotateImage(quarterTurn: 1 | -1) {
    const loaderText = 'Bild drehen...';
    this.loaderService.setLoading(loaderText);
    try {
      const img = this.image();
      const response = await fetch(getImageFormatUrl(img, img.LargestAvailableSize), { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`Bild konnte nicht geladen werden (${response.status})`);
      }
      const rotated = await this.imageConverterService.rotate(await response.blob(), quarterTurn, img.OriginalFileName);
      const scaledImages = await this.imageConverterService.prepareUpload(rotated, true);
      const replaced = await lastValueFrom(this.cmsRequestSv.replaceScaledImage(scaledImages, img.ID));

      const { FocusX: x, FocusY: y } = img;
      img.FocusX = quarterTurn === 1 ? 1 - y : y;
      img.FocusY = quarterTurn === 1 ? x : 1 - x;
      img.LargestAvailableSize = replaced.LargestAvailableSize;
      this.editFocusMode = false;

      const saved = this.isModal ? await this.updateMedia() : await this.askSaveService.save();
      if (!saved) {
        this.alertService.openAlert('Fehler', 'Das Bild wurde gedreht, der Fokuspunkt konnte aber nicht gespeichert werden.');
      }
      this.image.set({ ...img });
    } catch (error) {
      console.error(error);
      this.alertService.openAlert('Fehler', 'Das Bild konnte nicht gedreht werden.');
    } finally {
      this.loaderService.unsetLoading(loaderText);
    }
  }

  async onFilesDropped(files: FileList) {
    this.loaderService.setLoading('Bilder hochladen...');
    const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/svg+xml"]);

    try {
      if(imageTypes.has(files[0].type)) {
        const scaledImages = await this.imageConverterService.prepareUpload(files[0]);
        const img = await lastValueFrom(this.cmsRequestSv.replaceScaledImage(scaledImages, this.image().ID, files[0].name));
        this.editedImage.emit(img);
      } else {
        this.alertService.openAlert("Falsches Dateiformat", "Nur JPG, PNG, WEBP und SVG Bilder werden unterstützt");
      }
    } finally {
      this.loaderService.unsetLoading('Bilder hochladen...');
    }
  }
}
