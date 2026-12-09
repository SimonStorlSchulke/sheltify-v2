import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, output, Pipe, PipeTransform, Signal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LoaderService } from '@app/layout/loader/loader.service';
import { FileDropDirective } from '@app/media-library/file-drop.directive';
import { pickFiles } from '@app/media-library/pick-files';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { ImageEditorComponent } from '@app/media-library/image-editor/image-editor.component';
import { MediaEntryComponent } from '@app/media-library/media-entry/media-entry.component';
import { UnusedMediafilesComponent } from '@app/media-library/unused-mediafiles/unused-mediafiles.component';
import { AlertService } from '@app/services/alert.service';
import { AnimalService } from '@app/services/animal.service';
import { AskSaveService } from '@app/services/ask-save.service';
import { AuthService } from '@app/services/auth.service';
import { CmsRequestService } from '@app/services/cms-request.service';
import { ImageConverterService } from '@app/services/image-converter.service';
import { FinishableDialog, ModalService } from '@app/services/modal.service';
import { TagsService } from '@app/services/tags.service';
import { TagsManagerComponent } from '@app/editor/tags-manager/tags-manager.component';
import { TagComponent } from '@app/ui/tag/tag.component';
import pLimit from 'p-limit';
import { lastValueFrom, map, Observable } from 'rxjs';
import { NgOptionComponent, NgSelectComponent } from '@ng-select/ng-select';
import { CmsAnimal, CmsImage } from 'sheltify-lib/cms-types';

@Pipe({name: "mediaSelection", pure: true})
class MediaSelectionPipe implements PipeTransform {
  transform(value: { images: CmsImage[], selected: Set<string>, active: string }, ...args: any[]) {
    return {
      active: value.images.find(i => i.ID == value.active),
      selected: value.images.filter(i => value.selected.has(i.ID!)),
    }
  }
}

@Component({
  selector: 'app-media-library',
  imports: [
    AsyncPipe,
    MediaEntryComponent,
    FormsModule,
    MediaSelectionPipe,
    TagComponent,
    FileDropDirective,
    ImageEditorComponent,
    TextInputComponent,
    NgSelectComponent,
    NgOptionComponent,
  ],
  templateUrl: './media-library.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './media-library.component.scss'
})
export class MediaLibraryComponent extends FinishableDialog<CmsImage[]> implements OnInit {
  readonly isReadonly = inject(AuthService).isReadonly;
  private loaderService = inject(LoaderService);
  private cmsRequestSv = inject(CmsRequestService);
  private authSv = inject(AuthService);
  private imageConverterService = inject(ImageConverterService);
  tagsService = inject(TagsService);
  animalService = inject(AnimalService);
  private modalService = inject(ModalService);
  private alertService = inject(AlertService);
  private askSaveService = inject(AskSaveService);

  selectedTags = signal<string[]>([]);
  selectedAnimals = signal<CmsAnimal[]>([]);
  /** Show only media without tags and animals; excludes the tag and animal filters */
  onlyUnsorted = signal<boolean>(false);
  activeImageId = signal<string>("");
  selectedImageIds = signal(new Set<string>());
  filesHovered = signal<boolean>(false);
  pendingUploadsNumber = signal<number>(0);

  readonly pageSize = 100;
  currentPage = signal<number>(0);
  searchQuery = signal<string>("");

  /** On narrow screens the tags & animals filter list is collapsed behind a button */
  filtersOpen = signal<boolean>(false);
  activeFilterCount = computed(() =>
    this.selectedTags().length + this.selectedAnimals().length + (this.onlyUnsorted() ? 1 : 0));

  /** Search in the tags & animals filter list (selected entries stay visible) */
  filterQuery = signal<string>("");

  visibleTags = computed(() => {
    const query = this.filterQuery().trim().toLowerCase();
    const selected = this.selectedTags();
    return this.tagsService.availableTags()
      .filter(tag => !query || selected.includes(tag.ID) || tag.Name.toLowerCase().includes(query));
  });

  visibleAnimals = computed(() => {
    const query = this.filterQuery().trim().toLowerCase();
    const selectedIds = new Set(this.selectedAnimals().map(animal => animal.ID));
    return this.animalService.animals()
      .filter(animal => !query || selectedIds.has(animal.ID) || animal.Name?.toLowerCase().includes(query));
  });

  openTagsManager() {
    const dialogRef = this.modalService.open(TagsManagerComponent);
    // a deleted tag must not stay selected as filter
    dialogRef.closed.subscribe(() => {
      const existingIds = new Set(this.tagsService.availableTags().map(tag => tag.ID));
      this.selectedTags.update(ids => ids.filter(id => existingIds.has(id)));
    });
  }

  /**
   * Animals the user is currently editing (set by the animal editor). Image pickers pass them as
   * `preselectedAnimals`, so the library opened from there starts filtered to their images.
   */
  static readonly contextAnimals = signal<CmsAnimal[]>([]);

  isPicker = false;
  preselectedImage?: CmsImage;
  /** e.g. the animals of the animal editor the library was opened from */
  preselectedAnimals?: CmsAnimal[];

  private refreshImages = signal(0);

  images$: Signal<Observable<CmsImage[]>> = computed(() => {
    const tenant = this.authSv.getTenantID();
    const selectedTags = this.selectedTags()
    const selectedAnimals = this.selectedAnimals()
    const onlyUnsorted = this.onlyUnsorted();
    this.refreshImages();

    if (onlyUnsorted) {
      return this.cmsRequestSv.getMediaByTags([], tenant).pipe(
        map(images => images
          .filter(image => !image.MediaTags?.length && !image.TaggedAnimals?.length)
          .sort((a, b) => {
            if (a.Title == b.Title) return a.ID < b.ID ? -1 : 1
            else return a.Title < b.Title ? -1 : 1
          })),
      );
    }

    if(selectedAnimals.length > 0) {
      const animalIds = selectedAnimals.map(animal => animal.ID);
      return this.cmsRequestSv.getMediaByAnimalIDs(animalIds).pipe(
        map(images => images.sort((a, b) => {
          if (a.Title == b.Title) return a.ID < b.ID ? -1 : 1
          else return a.Title < b.Title ? -1 : 1
        })),
      );
    }

    const tags = this.tagsService.availableTags()
      .filter(tag => selectedTags.includes(tag.ID))
      .map(tag => tag.Name);

    return this.cmsRequestSv.getMediaByTags(tags, tenant).pipe(
      map(images => images.sort((a, b) => {
        if (a.Title == b.Title) return a.ID < b.ID ? -1 : 1
        else return a.Title < b.Title ? -1 : 1
      })),
    );
  });

  async ngOnInit() {
    this.setPreselectedImage();
    if (this.preselectedAnimals?.length) {
      this.selectedAnimals.set([...this.preselectedAnimals]);
    }
    await this.checkUnusedMediaFilesOnceAWeek();
    this.tagsService.updateAvailableTags();
  }

  private setPreselectedImage() {
    if (this.preselectedImage) {
      this.selectedImageIds().add(this.preselectedImage!.ID)
      this.activeImageId.set(this.preselectedImage!.ID)
    }
  }

  async getUnusedMediaFiles(): Promise<CmsImage[]> {
    return await this.cmsRequestSv.getUnlinkedMediaFiles();
  }

  async getOldUnusedMediaFiles(): Promise<CmsImage[]> {
    let unlinkedMediaFiles = await this.cmsRequestSv.getUnlinkedMediaFiles();
    return unlinkedMediaFiles.filter(mediaFile => {
      const diffMs = Date.now() - new Date(mediaFile.CreatedAt as any).getTime();
      const minutes = diffMs / 60000;
      const hours = minutes / 60;
      const days = hours / 24;
      return days > 7
    });
  }

  async openUnusedMediaDeleter() {
    await this.modalService.openFinishable(UnusedMediafilesComponent, {
      unusedMediafiles: this.unusedImages(),
    });
    this.refreshImages.update((i) => i + 1);
  }

  editedImages = signal(new Map<string, CmsImage>([]));

  pickedImages = output<string[]>();

  unusedImages = signal<CmsImage[] | undefined>(undefined);


  private async checkUnusedMediaFilesOnceAWeek() {
    const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

    const lastCheck = Number(localStorage.getItem('unusedMediaLastCheck'));
    const now = Date.now();

    if (!lastCheck || now - lastCheck > ONE_WEEK_MS) {
      this.unusedImages.set(await this.getOldUnusedMediaFiles());
      localStorage.setItem('unusedMediaLastCheck', String(now));
    }
  }

  async updateUnusedMediaFiles() {
    this.unusedImages.set(await this.getUnusedMediaFiles());
    if(this.unusedImages()!.length > 0) {
      await this.openUnusedMediaDeleter();
    } else {
      this.alertService.openToast('Keine unverwendeten Bilder gefunden', '', 'success')
    }
  }

  clearSelection() {
    this.selectedImageIds.set(new Set());
    this.activeImageId.set("");
  }

  async toggleSelect(id: string, e: MouseEvent, currentImageList: CmsImage[]) {
    // in the picker, pending changes belong to the editor the library was opened from
    if (!this.isModal && id !== this.activeImageId()) {
      const hadChanges = this.askSaveService.dirty();
      if (!await this.askSaveService.askSave()) return;
      // edits are made on the listed image itself - reload to drop discarded ones
      if (hadChanges) this.refreshImages.update(i => i + 1);
    }

    this.selectedImageIds.update(ids => {
      if (e.shiftKey) {
        const allIds = currentImageList.map(i => i.ID);
        const currentImageIndex = allIds.indexOf(id);
        const previousSelectedImageIndex = allIds.indexOf(this.activeImageId())
        const idsToSelect = currentImageIndex > previousSelectedImageIndex ?
          allIds.slice(previousSelectedImageIndex, currentImageIndex + 1)
          : allIds.slice(currentImageIndex, previousSelectedImageIndex + 1);

        return new Set([...ids.values(), ...idsToSelect]);
      }

      if (e.ctrlKey) {
        ids.has(id) ? ids.delete(id) : ids.add(id);
        return ids;
      }
      return new Set([id])
    });

    if (this.selectedImageIds().has(id)) {
      this.activeImageId.set(id);
    } else {
      this.activeImageId.set("")
    }
  }

  async uploadImages() {
    const files = await pickFiles({ multiple: true });
    if (files) await this.onFilesDropped(files);
  }

  async onFilesDropped(files: FileList) {
    if (this.isReadonly()) return;
    this.pendingUploadsNumber.set(files.length);
    this.loaderService.setLoading('Dateien hochladen...');

    try {
      console.log(`Uploading ${files.length} files...`);

      const tags = this.tagsService
        .availableTags()
        .filter(tag => this.selectedTags().includes(tag.ID))
        .map(tag => tag.Name)
        .join(",");

      const animalIds = this.selectedAnimals()
        .map(animal => animal.ID)
        .join(",");


      const limit = pLimit(4);

      const uploadPromises = Array.from(files).map(file =>
        limit(async () => {
          const cmsImage = this.imageConverterService.isConvertibleImage(file)
            ? await lastValueFrom(this.cmsRequestSv.uploadScaledImage(
              await this.imageConverterService.prepareUpload(file), file.name, tags, animalIds))
            : await lastValueFrom(this.cmsRequestSv.uploadFile(file, file.name, tags, animalIds));
          this.pendingUploadsNumber.update(i => i-1);
          return cmsImage;
        })
      );

      const uploadedImages = await Promise.all(uploadPromises);

      const imageIds = new Set(uploadedImages.map(img => img.ID));

      this.refreshImages.update(i => i + 1);
      this.selectedImageIds.set(imageIds);
      this.activeImageId.set(uploadedImages.length === 1 ? uploadedImages[0].ID : "");
    } catch (error) {
      console.error(error);
      this.refreshImages.update(i => i + 1);
      this.alertService.openAlert('Fehler', 'Nicht alle Dateien konnten hochgeladen werden.');
    } finally {
      this.pendingUploadsNumber.set(0);
      this.loaderService.unsetLoading('Dateien hochladen...');
    }
  }

  onFilesHovered($event: boolean) {
    this.filesHovered.set($event && !this.isReadonly());
  }

  async deleteSelectedImages() {
    if (this.selectedImageIds().size === 0) return;
    if(this.unusedImages() === undefined) {
      this.unusedImages.set(await this.getUnusedMediaFiles());
    }

    const unusedSelectedImages = Array.from(this.selectedImageIds())
      .filter(id => this.unusedImages()!.some(img => img.ID == id));

    if(unusedSelectedImages.length !== this.selectedImageIds().size) {
      if(this.selectedImageIds().size == 1) {
        await this.alertService.openAlert("Bild wird noch verwendet", "Dieses Bild wird noch verwendet und kann nicht gelöscht werden")
        return;
      } else if(this.selectedImageIds().size > 1) {
        await this.alertService.openAlert("Bilder werden noch verwendet", "Einige dieser Bilder werden noch verwendet und können nicht gelöscht werden")
      }
    }
    if (unusedSelectedImages.length === 0) return;
    const what = unusedSelectedImages.length === 1 ? 'Bild' : `${unusedSelectedImages.length} Bilder`;
    if (!await this.alertService.confirmDelete(what)) return;

    try {
      await lastValueFrom(this.cmsRequestSv.deleteImages(unusedSelectedImages));
    } finally {
      this.refreshImages.update((i) => i + 1);
    }
  }

  addEditedImage(image: CmsImage) {
    this.editedImages.update(map => map.set(image.ID, image));
  }

  /** Tags picked in the sidebar to add to / remove from all selected images */
  bulkTagIds = signal<string[]>([]);

  async applyTagsToSelection(mode: 'add' | 'remove') {
    const tagIds = this.bulkTagIds();
    const mediaIds = Array.from(this.selectedImageIds());
    if (tagIds.length === 0 || mediaIds.length === 0) return;

    const loaderText = 'Tags werden gespeichert...';
    this.loaderService.setLoading(loaderText);
    try {
      const saved = await this.cmsRequestSv.bulkUpdateMediaTags(
        mediaIds,
        mode === 'add' ? tagIds : [],
        mode === 'remove' ? tagIds : [],
      );
      saved?.forEach(image => this.addEditedImage(image));
      this.bulkTagIds.set([]);
    } finally {
      this.loaderService.unsetLoading(loaderText);
      this.refreshImages.update(i => i + 1);
    }
  }

  pickImages(selectedIds: Set<string>, images: CmsImage[]) {
    // TODO: Auch aktuell NICHT angezeigte Bilder auswählbar machen?
    const selectedImages = Array.from(images).filter(img => selectedIds.has(img.ID));
    this.finishSubject.next(selectedImages);
  }

  dblClickSelectImage(image: CmsImage) {
    if(this.isModal) {
      this.finishSubject.next([image]);
    }
  }

  onSearchChange(query: string) {
    this.searchQuery.set(query);
    this.currentPage.set(0);
  }

  filterImages(images: CmsImage[], query: string): CmsImage[] {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return images;

    return images.filter(image => {
      const haystack = [
        image.Title,
        ...(image.MediaTags ?? []).map(tag => tag.Name),
        ...(image.TaggedAnimals ?? []).map(animal => animal.Name),
      ].join(" ").toLowerCase();
      return terms.every(term => haystack.includes(term));
    });
  }

  getPageCount(totalImages: number): number {
    return Math.max(1, Math.ceil(totalImages / this.pageSize));
  }

  getClampedPage(totalImages: number): number {
    return Math.min(this.currentPage(), this.getPageCount(totalImages) - 1);
  }

  getPagedImages(images: CmsImage[]): CmsImage[] {
    const start = this.getClampedPage(images.length) * this.pageSize;
    return images.slice(start, start + this.pageSize);
  }

  goToPage(page: number, totalImages: number, list?: HTMLElement) {
    const clamped = Math.max(0, Math.min(page, this.getPageCount(totalImages) - 1));
    this.currentPage.set(clamped);
    if (list) list.scrollTop = 0;
  }

  toggleUnsorted(e: Event) {
    this.currentPage.set(0);
    const checked = (e.target as HTMLInputElement).checked;
    if (checked) {
      this.selectedTags.set([]);
      this.selectedAnimals.set([]);
    }
    this.onlyUnsorted.set(checked);
  }

  toggleTag(e: Event, tagId: string) {
    this.currentPage.set(0);
    this.onlyUnsorted.set(false);
    const checked = (e.target as HTMLInputElement).checked;
    const previousTags = this.selectedTags();
    if(!checked) {
    const tags = previousTags.filter(cTagId => cTagId !== tagId);
      this.selectedTags.set(tags);
    } else {
      this.selectedTags.update(tags => [...tags, tagId])
    }
  }

  toggleAnimal(e: Event, animal: CmsAnimal) {
    this.currentPage.set(0);
    this.onlyUnsorted.set(false);
    const checked = (e.target as HTMLInputElement).checked;
    const previousTags = this.selectedAnimals();
    if(!checked) {
    const animals = previousTags.filter(cAnimal => cAnimal.ID !== animal.ID);
      this.selectedAnimals.set(animals);
    } else {
      this.selectedAnimals.update(animals => [...animals, animal]);
    }
  }
}

