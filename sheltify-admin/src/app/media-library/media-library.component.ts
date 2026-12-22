import { Dialog } from '@angular/cdk/dialog';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { TagsManagerComponent } from '@app/editor/tags-manager/tags-manager.component';
import { LoaderService } from '@app/layout/loader/loader.service';
import { FileDropDirective } from '@app/media-library/file-drop.directive';
import { ImageEditorComponent } from '@app/media-library/image-editor/image-editor.component';
import { MediaEntryComponent } from '@app/media-library/media-entry/media-entry.component';
import { pickFiles } from '@app/media-library/pick-files';
import { SHARED_FILES_PARAM, takeSharedFiles } from '@app/media-library/shared-files';
import { UploadDialogComponent } from '@app/media-library/upload-dialog/upload-dialog.component';
import { UnusedMediafilesComponent } from '@app/media-library/unused-mediafiles/unused-mediafiles.component';
import { AlertService } from '@app/services/alert.service';
import { AnimalService } from '@app/services/animal.service';
import { AskSaveService } from '@app/services/ask-save.service';
import { AuthService } from '@app/services/auth.service';
import { CmsRequestService } from '@app/services/cms-request.service';
import { ImageConverterService } from '@app/services/image-converter.service';
import { FinishableDialog, ModalService } from '@app/services/modal.service';
import { TagsService } from '@app/services/tags.service';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { CheckMenuComponent, CheckMenuOption } from '@app/ui/check-menu/check-menu.component';
import { DropdownComponent } from '@app/ui/dropdown/dropdown.component';
import { TagComponent } from '@app/ui/tag/tag.component';
import { Router } from '@angular/router';
import pLimit from 'p-limit';
import { firstValueFrom, lastValueFrom } from 'rxjs';
import { CmsAnimal, CmsImage } from 'sheltify-lib/cms-types';
import { imageSizeOrder, isSvgImage } from 'sheltify-lib/image-utils';

const SORT_MODES = { title: 'Titel', newest: 'Neueste zuerst', size: 'Kleinste zuerst' };
const TILE_SIZES = { small: 'Klein', medium: 'Mittel', large: 'Groß' };
const TILE_WIDTHS = { small: 100, medium: 150, large: 230 };

type SortMode = keyof typeof SORT_MODES;
type TileSize = keyof typeof TILE_SIZES;

/** Entries rendered at first and added whenever the end of the list is scrolled into view */
const RENDER_BATCH = 100;

function storedOption<T extends string>(key: string, options: Record<T, unknown>, fallback: T): T {
  const stored = localStorage.getItem(key);
  return stored !== null && stored in options ? stored as T : fallback;
}

function compareTitles(a: CmsImage, b: CmsImage): number {
  if (a.Title == b.Title) return a.ID < b.ID ? -1 : 1;
  return a.Title < b.Title ? -1 : 1;
}

/** Index of LargestAvailableSize; svgs and non-image files, which are not scaled, come last */
function sizeRank(image: CmsImage): number {
  const index = imageSizeOrder.indexOf(image.LargestAvailableSize);
  return index < 0 || isSvgImage(image) ? imageSizeOrder.length : index;
}

function pixelCount(image: CmsImage): number {
  return (image.Width ?? 0) * (image.Height ?? 0);
}

@Component({
  selector: 'app-media-library',
  imports: [
    MediaEntryComponent,
    TagComponent,
    FileDropDirective,
    ImageEditorComponent,
    BtIconComponent,
    CheckMenuComponent,
    DropdownComponent,
  ],
  templateUrl: './media-library.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './media-library.component.scss',
  host: {
    '[class.in-dialog]': 'isModal',
    '(document:keydown)': 'onKeydown($event)',
  },
})
export class MediaLibraryComponent extends FinishableDialog<CmsImage[]> implements OnInit {
  readonly isReadonly = inject(AuthService).isReadonlyWithout('MEDIA');
  private loaderService = inject(LoaderService);
  private cmsRequestSv = inject(CmsRequestService);
  private authSv = inject(AuthService);
  private imageConverterService = inject(ImageConverterService);
  private tagsService = inject(TagsService);
  private animalService = inject(AnimalService);
  private modalService = inject(ModalService);
  private alertService = inject(AlertService);
  private askSaveService = inject(AskSaveService);
  private dialog = inject(Dialog);
  private injector = inject(Injector);
  private router = inject(Router);

  /**
   * Animals the user is currently editing (set by the animal editor). Image pickers pass them as
   * `preselectedAnimals`, so the library opened from there starts filtered to their images.
   */
  static readonly contextAnimals = signal<CmsAnimal[]>([]);

  isPicker = false;
  /** Lets a picker choose more than one image */
  pickMultiple = false;
  preselectedImage?: CmsImage;
  /** e.g. the animals of the animal editor the library was opened from */
  preselectedAnimals?: CmsAnimal[];

  // ---- media ----

  private images = signal<CmsImage[] | undefined>(undefined);
  /** Entries saved since the media were loaded */
  private editedImages = signal<ReadonlyMap<string, CmsImage>>(new Map());

  loaded = computed(() => this.images() !== undefined);

  // sorted before the edits are applied: an edited entry keeps its place
  private sortedImages = computed(() => {
    const images = [...this.images() ?? []];
    if (this.sortMode() === 'newest') {
      return images.sort((a, b) => new Date(b.CreatedAt ?? 0).getTime() - new Date(a.CreatedAt ?? 0).getTime());
    }
    if (this.sortMode() === 'size') {
      return images.sort((a, b) => sizeRank(a) - sizeRank(b) || pixelCount(a) - pixelCount(b) || compareTitles(a, b));
    }
    return images.sort(compareTitles);
  });

  private allImages = computed(() => {
    const edited = this.editedImages();
    return this.sortedImages().map(image => edited.get(image.ID) ?? image);
  });

  private imagesById = computed(() => new Map(this.allImages().map(image => [image.ID, image])));

  /** Media used nowhere */
  private unusedMedia = signal<CmsImage[]>([]);
  /** Unused media to mark and filter for, except those the user wants to keep */
  unusedMediaIds = computed(() => {
    const byId = this.imagesById();
    return new Set(this.unusedMedia().map(image => image.ID).filter(id => !byId.get(id)?.KeepUnused));
  });

  // ---- filters ----

  searchQuery = signal('');
  selectedTags = signal<string[]>([]);
  selectedAnimals = signal<CmsAnimal[]>([]);
  /** Show only media without tags and animals; excludes the tag and animal filters */
  onlyUnsorted = signal(false);
  onlyUnused = signal(false);

  tagOptions = computed<CheckMenuOption[]>(() => this.tagsService.availableTags()
    .map(tag => ({ id: tag.ID, name: tag.Name, tag, checked: this.selectedTags().includes(tag.ID) })));

  animalOptions = computed<CheckMenuOption[]>(() => {
    const selectedIds = new Set(this.selectedAnimals().map(animal => animal.ID));
    return this.animalService.animals()
      .map(animal => ({ id: animal.ID, name: animal.Name, checked: selectedIds.has(animal.ID) }));
  });

  activeTags = computed(() => this.tagsService.availableTags().filter(tag => this.selectedTags().includes(tag.ID)));

  hasFilters = computed(() =>
    this.selectedTags().length > 0 || this.selectedAnimals().length > 0 || this.onlyUnsorted() || this.onlyUnused() || !!this.searchQuery().trim());

  filteredImages = computed(() => {
    const tagIds = new Set(this.selectedTags());
    const animalIds = new Set(this.selectedAnimals().map(animal => animal.ID));
    const onlyUnsorted = this.onlyUnsorted();
    const unusedIds = this.onlyUnused() ? this.unusedMediaIds() : undefined;
    const terms = this.searchQuery().trim().toLowerCase().split(/\s+/).filter(Boolean);

    return this.allImages().filter(image => {
      const tags = image.MediaTags ?? [];
      const animals = image.TaggedAnimals ?? [];
      if (onlyUnsorted && (tags.length > 0 || animals.length > 0)) return false;
      if (unusedIds && !unusedIds.has(image.ID)) return false;
      if (tagIds.size > 0 && !tags.some(tag => tagIds.has(tag.ID))) return false;
      if (animalIds.size > 0 && !animals.some(animal => animalIds.has(animal.ID))) return false;
      if (terms.length === 0) return true;

      const haystack = [image.Title, ...tags.map(tag => tag.Name), ...animals.map(animal => animal.Name)]
        .join(' ').toLowerCase();
      return terms.every(term => haystack.includes(term));
    });
  });

  // ---- view ----

  readonly sortModes = Object.entries(SORT_MODES) as [SortMode, string][];
  readonly tileSizes = Object.entries(TILE_SIZES) as [TileSize, string][];

  sortMode = signal<SortMode>(storedOption('mediaSortMode', SORT_MODES, 'title'));
  tileSize = signal<TileSize>(storedOption('mediaTileSize', TILE_SIZES, 'medium'));
  tileWidth = computed(() => TILE_WIDTHS[this.tileSize()]);

  private scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private endOfList = viewChild<ElementRef<HTMLElement>>('endOfList');

  private renderLimit = signal(RENDER_BATCH);
  renderedImages = computed(() => this.filteredImages().slice(0, this.renderLimit()));
  hasMore = computed(() => this.filteredImages().length > this.renderLimit());

  // ---- selection ----

  selectedImageIds = signal<ReadonlySet<string>>(new Set());
  /** Last clicked entry, start of a range selected with the shift key */
  private anchorId = '';
  /** Whether the side panel shows the selected image */
  detailsOpen = signal(false);

  detailImage = computed(() => {
    const ids = [...this.selectedImageIds()];
    return this.detailsOpen() && ids.length === 1 ? this.imagesById().get(ids[0]) : undefined;
  });

  detailIndex = computed(() => {
    const id = this.detailImage()?.ID;
    return this.filteredImages().findIndex(image => image.ID === id);
  });

  selectMode = computed(() => this.selectedImageIds().size > 0 && !this.detailImage());

  /** Tags of the selected media, to add to or remove from all of them */
  bulkTagOptions = computed<CheckMenuOption[]>(() => {
    const selected = this.getSelectedImages();
    return this.tagsService.availableTags().map(tag => {
      const count = selected.filter(image => image.MediaTags?.some(t => t.ID === tag.ID)).length;
      return {
        id: tag.ID,
        name: tag.Name,
        tag,
        checked: count > 0 && count === selected.length,
        partial: count > 0 && count < selected.length,
      };
    });
  });

  filesHovered = signal(false);
  pendingUploads = signal(0);
  /** Unused media offered for deletion */
  unusedImages = signal<CmsImage[]>([]);

  constructor() {
    super();

    effect(() => {
      localStorage.setItem('mediaSortMode', this.sortMode());
      localStorage.setItem('mediaTileSize', this.tileSize());
    });

    // also runs after each batch, until the end of the list is out of view
    effect(onCleanup => {
      this.renderedImages();
      const end = this.endOfList()?.nativeElement;
      if (!end) return;
      const observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) this.renderLimit.update(limit => limit + RENDER_BATCH);
      }, { root: this.scroller()?.nativeElement, rootMargin: '800px' });
      observer.observe(end);
      onCleanup(() => observer.disconnect());
    });
  }

  async ngOnInit() {
    if (this.preselectedImage) {
      this.selectedImageIds.set(new Set([this.preselectedImage.ID]));
      this.anchorId = this.preselectedImage.ID;
    }
    if (this.preselectedAnimals?.length) {
      this.selectedAnimals.set([...this.preselectedAnimals]);
    }
    this.tagsService.updateAvailableTags();
    const unusedMedia = this.loadUnusedMedia().catch(error => {
      console.error(error);
      return undefined;
    });
    await this.loadImages();
    if (!this.isPicker && !this.isModal) await this.uploadSharedFiles();
    const unused = await unusedMedia;
    if (unused && !this.isPicker) this.offerUnusedMediaOnceAWeek(unused);
  }

  /** Uploads images shared to the installed admin app from another app, e.g. WhatsApp */
  private async uploadSharedFiles() {
    if (!this.router.parseUrl(this.router.url).queryParamMap.has(SHARED_FILES_PARAM)) return;
    await this.router.navigate([], { queryParams: { [SHARED_FILES_PARAM]: null }, queryParamsHandling: 'merge', replaceUrl: true });
    const files = await takeSharedFiles();
    if (files.length === 0) return;
    if (this.isReadonly()) {
      this.alertService.openAlert('Keine Berechtigung', 'Mit diesem Zugang können keine Dateien hochgeladen werden.');
      return;
    }
    // shared files are gone once the dialog is dismissed, so it only closes via its buttons
    await this.onFilesDropped(files, true);
  }

  private async loadImages() {
    try {
      const images = await firstValueFrom(this.cmsRequestSv.getMediaByTags([], this.authSv.getTenantID()));
      this.images.set(images ?? []);
      this.editedImages.set(new Map());
    } catch (error) {
      console.error(error);
      if (!this.loaded()) this.images.set([]);
    }
  }

  addEditedImage(image: CmsImage) {
    this.editedImages.update(edited => new Map(edited).set(image.ID, image));
  }

  // ---- filters ----

  private resetScroll() {
    this.renderLimit.set(RENDER_BATCH);
    this.scroller()?.nativeElement.scrollTo({ top: 0 });
  }

  onSearchChange(query: string) {
    this.searchQuery.set(query);
    this.resetScroll();
  }

  toggleUnsorted() {
    this.onlyUnsorted.update(onlyUnsorted => !onlyUnsorted);
    this.selectedTags.set([]);
    this.selectedAnimals.set([]);
    this.resetScroll();
  }

  toggleUnused() {
    this.onlyUnused.update(onlyUnused => !onlyUnused);
    this.resetScroll();
  }

  toggleTag(tagId: string) {
    this.onlyUnsorted.set(false);
    this.selectedTags.update(ids => ids.includes(tagId) ? ids.filter(id => id !== tagId) : [...ids, tagId]);
    this.resetScroll();
  }

  toggleAnimal(animalId: string) {
    this.onlyUnsorted.set(false);
    const animal = this.animalService.animals().find(animal => animal.ID === animalId);
    this.selectedAnimals.update(animals => {
      const others = animals.filter(other => other.ID !== animalId);
      return others.length < animals.length || !animal ? others : [...animals, animal];
    });
    this.resetScroll();
  }

  clearFilters() {
    this.searchQuery.set('');
    this.selectedTags.set([]);
    this.selectedAnimals.set([]);
    this.onlyUnsorted.set(false);
    this.onlyUnused.set(false);
    this.resetScroll();
  }

  setSortMode(mode: SortMode) {
    this.sortMode.set(mode);
    this.resetScroll();
  }

  openTagsManager() {
    const dialogRef = this.modalService.open(TagsManagerComponent);
    // a deleted tag must not stay selected as filter
    dialogRef.closed.subscribe(() => {
      const existingIds = new Set(this.tagsService.availableTags().map(tag => tag.ID));
      this.selectedTags.update(ids => ids.filter(id => existingIds.has(id)));
    });
  }

  // ---- selection ----

  private getSelectedImages(): CmsImage[] {
    const byId = this.imagesById();
    return [...this.selectedImageIds()].map(id => byId.get(id)).filter(image => image !== undefined);
  }

  /** Saves the changes of the image shown in the side panel. Resolves to false if the user wants to stay there. */
  private async leaveDetails(): Promise<boolean> {
    // in the picker, pending changes belong to the editor the library was opened from
    if (this.isModal) return true;
    const hadChanges = this.askSaveService.dirty();
    if (!await this.askSaveService.askSave()) return false;
    // edits are made on the listed image itself - reload to drop discarded ones
    if (hadChanges) this.loadImages();
    return true;
  }

  async onEntryClick(image: CmsImage, event: Event) {
    const { shiftKey, ctrlKey, metaKey } = event as MouseEvent | KeyboardEvent;
    const multiple = !this.isPicker || this.pickMultiple;
    const addsOnTap = this.selectMode() && (event as PointerEvent).pointerType === 'touch';

    if (multiple && shiftKey) {
      await this.selectRange(image);
    } else if (multiple && (ctrlKey || metaKey || this.isPicker || addsOnTap)) {
      await this.toggleSelected(image);
    } else {
      await this.selectOnly(image);
    }
  }

  async toggleSelected(image: CmsImage) {
    if (!await this.leaveDetails()) return;
    const ids = new Set(this.selectedImageIds());
    if (!ids.delete(image.ID)) ids.add(image.ID);
    this.anchorId = image.ID;
    this.setSelection(ids, this.isPicker && this.detailsOpen());
  }

  private async selectRange(image: CmsImage) {
    const list = this.filteredImages();
    const start = list.findIndex(entry => entry.ID === this.anchorId);
    if (start === -1) return this.toggleSelected(image);
    if (!await this.leaveDetails()) return;
    const end = list.findIndex(entry => entry.ID === image.ID);
    const range = list.slice(Math.min(start, end), Math.max(start, end) + 1);
    this.setSelection(new Set([...this.selectedImageIds(), ...range.map(entry => entry.ID)]), false, image.ID);
  }

  private async selectOnly(image: CmsImage) {
    if (image.ID !== this.detailImage()?.ID && !await this.leaveDetails()) return;
    this.anchorId = image.ID;
    this.setSelection(new Set([image.ID]), !this.isPicker || this.detailsOpen());
  }

  /** The columns change when the side panel opens or closes: keeps the given entry where it is on screen. */
  private setSelection(ids: ReadonlySet<string>, detailsOpen: boolean, fixedEntryId = this.anchorId) {
    const topBefore = this.entryElement(fixedEntryId)?.getBoundingClientRect().top;
    this.selectedImageIds.set(ids);
    this.detailsOpen.set(detailsOpen);

    afterNextRender(() => {
      const entry = this.entryElement(fixedEntryId);
      const scroller = this.scroller()?.nativeElement;
      if (!entry || !scroller) return;
      if (topBefore !== undefined) scroller.scrollTop += entry.getBoundingClientRect().top - topBefore;
      if (detailsOpen) entry.scrollIntoView({ block: 'nearest' });
    }, { injector: this.injector });
  }

  private entryElement(id: string): HTMLElement | null {
    return id ? this.scroller()?.nativeElement.querySelector<HTMLElement>(`[data-id="${id}"]`) ?? null : null;
  }

  openDetails() {
    this.setSelection(this.selectedImageIds(), true);
  }

  async closeDetails() {
    if (!await this.leaveDetails()) return;
    this.setSelection(this.isPicker ? this.selectedImageIds() : new Set(), false);
  }

  async showNeighbour(offset: 1 | -1) {
    const index = this.detailIndex();
    const neighbour = index === -1 ? undefined : this.filteredImages()[index + offset];
    if (!neighbour) return;
    this.renderLimit.update(limit => Math.max(limit, index + offset + 1));
    await this.selectOnly(neighbour);
  }

  async clearSelection() {
    if (this.selectedImageIds().size === 0 || !await this.leaveDetails()) return;
    this.setSelection(new Set(), false);
  }

  onListClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    const onScrollbar = target === this.scroller()?.nativeElement && event.offsetX > target.clientWidth;
    if (!onScrollbar && !target.closest('app-media-entry, button')) this.clearSelection();
  }

  selectAll() {
    this.setSelection(new Set([...this.selectedImageIds(), ...this.filteredImages().map(image => image.ID)]), false);
  }

  onKeydown(event: KeyboardEvent) {
    const ownDialogs = this.isModal ? 1 : 0;
    if (event.defaultPrevented || this.dialog.openDialogs.length > ownDialogs) return;
    if ((event.target as Element | null)?.closest?.('input, textarea, select, ng-select')) return;

    // the picker is a dialog, which closes on Escape by itself
    if (event.key === 'Escape' && !this.isModal) {
      if (this.detailImage()) this.closeDetails();
      else if (this.selectMode()) this.clearSelection();
    } else if (this.detailImage() && event.key === 'ArrowLeft') {
      event.preventDefault();
      this.showNeighbour(-1);
    } else if (this.detailImage() && event.key === 'ArrowRight') {
      event.preventDefault();
      this.showNeighbour(1);
    }
  }

  pickImages() {
    this.finishWith(this.getSelectedImages());
  }

  pickOnDoubleClick(image: CmsImage) {
    if (!this.isPicker) return;
    const others = this.pickMultiple ? this.getSelectedImages().filter(other => other.ID !== image.ID) : [];
    this.finishWith([...others, image]);
  }

  // ---- upload ----

  async uploadImages() {
    const files = await pickFiles({ multiple: true });
    if (files) await this.onFilesDropped(files);
  }

  onFilesHovered(hovered: boolean) {
    this.filesHovered.set(hovered && !this.isReadonly());
  }

  /** Asks for the tags and animals of the files first, preselecting those the library is filtered by */
  async onFilesDropped(files: FileList | File[], disableDialogClose = false) {
    // the list is emptied when the drop event is over
    const droppedFiles = Array.from(files);
    if (this.isReadonly() || droppedFiles.length === 0 || !await this.leaveDetails()) return;

    const assignment = await this.modalService.openFinishable(UploadDialogComponent, {
      files: droppedFiles,
      selectedTagIds: this.activeTags().map(tag => tag.ID),
      selectedAnimalIds: this.selectedAnimals().map(animal => animal.ID),
    }, 'modal-lg', disableDialogClose);
    if (!assignment) return;
    this.pendingUploads.set(droppedFiles.length);
    this.loaderService.setLoading('Dateien hochladen...');

    try {
      const tags = assignment.tagNames.join(',');
      const animalIds = assignment.animalIds.join(',');
      const limit = pLimit(4);

      const uploadedImages = await Promise.all(droppedFiles.map(file =>
        limit(async () => {
          const cmsImage = this.imageConverterService.isConvertibleImage(file)
            ? await lastValueFrom(this.cmsRequestSv.uploadScaledImage(
              await this.imageConverterService.prepareUpload(file), file.name, tags, animalIds))
            : await lastValueFrom(this.cmsRequestSv.uploadFile(file, file.name, tags, animalIds));
          this.pendingUploads.update(count => count - 1);
          return cmsImage;
        })
      ));

      await this.loadImages();
      this.unusedMedia.update(unused => [...unused, ...uploadedImages]);
      const uploadedIds = uploadedImages.map(image => image.ID);
      const ids = this.isPicker && !this.pickMultiple ? uploadedIds.slice(0, 1) : uploadedIds;
      this.anchorId = ids[0];
      this.showInList(ids[0]);
      this.setSelection(new Set(ids), !this.isPicker && ids.length === 1);
    } catch (error) {
      console.error(error);
      await this.loadImages();
      this.alertService.openAlert('Fehler', 'Nicht alle Dateien konnten hochgeladen werden.');
    } finally {
      this.pendingUploads.set(0);
      this.loaderService.unsetLoading('Dateien hochladen...');
    }
  }

  private showInList(id: string) {
    const index = this.filteredImages().findIndex(image => image.ID === id);
    if (index === -1) return;
    this.renderLimit.update(limit => Math.max(limit, index + 1));
    afterNextRender(() => this.entryElement(id)?.scrollIntoView({ block: 'center' }), { injector: this.injector });
  }

  // ---- tags and deletion ----

  async toggleTagOfSelection(option: CheckMenuOption) {
    const mediaIds = this.getSelectedImages().map(image => image.ID);
    if (mediaIds.length === 0) return;

    const loaderText = 'Tags werden gespeichert...';
    this.loaderService.setLoading(loaderText);
    try {
      const saved = await this.cmsRequestSv.bulkUpdateMediaTags(
        mediaIds,
        option.checked ? [] : [option.id],
        option.checked ? [option.id] : [],
      );
      saved?.forEach(image => this.addEditedImage(image));
    } finally {
      await this.loadImages();
      this.loaderService.unsetLoading(loaderText);
    }
  }

  async deleteSelectedImages() {
    if (this.selectedImageIds().size === 0 || !await this.leaveDetails()) return;

    const ids = [...this.selectedImageIds()];
    const unusedIds = new Set((await this.loadUnusedMedia()).map(image => image.ID));
    const deletableIds = ids.filter(id => unusedIds.has(id));

    if (deletableIds.length < ids.length) {
      if (ids.length === 1) {
        await this.alertService.openAlert("Bild wird noch verwendet", "Dieses Bild wird noch verwendet und kann nicht gelöscht werden");
      } else {
        await this.alertService.openAlert("Bilder werden noch verwendet", "Einige dieser Bilder werden noch verwendet und können nicht gelöscht werden");
      }
    }
    if (deletableIds.length === 0) return;
    const what = deletableIds.length === 1 ? 'Bild' : `${deletableIds.length} Bilder`;
    if (!await this.alertService.confirmDelete(what)) return;

    try {
      await lastValueFrom(this.cmsRequestSv.deleteImages(deletableIds));
      this.onDeleted(deletableIds);
    } finally {
      await this.loadImages();
    }
  }

  private onDeleted(deletedIds: string[]) {
    const ids = new Set(this.selectedImageIds());
    deletedIds.forEach(id => ids.delete(id));
    this.setSelection(ids, this.detailsOpen() && ids.size > 0);
    const isDeleted = (image: CmsImage) => deletedIds.includes(image.ID);
    this.unusedImages.update(images => images.filter(image => !isDeleted(image)));
    this.unusedMedia.update(images => images.filter(image => !isDeleted(image)));
  }

  // ---- unused media ----

  private async loadUnusedMedia() {
    const unused = await this.cmsRequestSv.getUnusedMediaFiles();
    this.unusedMedia.set(unused);
    return unused;
  }

  private offerUnusedMediaOnceAWeek(unused: CmsImage[]) {
    const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
    const lastCheck = Number(localStorage.getItem('unusedMediaLastCheck'));
    const now = Date.now();
    if (lastCheck && now - lastCheck <= ONE_WEEK_MS) return;

    this.unusedImages.set(unused.filter(image =>
      !image.KeepUnused && now - new Date(image.CreatedAt as any).getTime() > ONE_WEEK_MS));
    localStorage.setItem('unusedMediaLastCheck', String(now));
  }

  async openUnusedMediaDeleter() {
    const deletedIds = await this.modalService.openFinishable(UnusedMediafilesComponent, {
      unusedMediafiles: this.unusedImages(),
    });
    if (!deletedIds) return;
    this.onDeleted(deletedIds);
    await this.loadImages();
  }
}
