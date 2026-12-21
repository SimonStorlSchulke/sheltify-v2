import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, model, OnInit, signal, TemplateRef, viewChild, ViewContainerRef, DestroyRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { createNewAnimal } from '@app/cms-types/cms-type.factory';
import { CheckboxInputComponent } from '@app/forms/checkbox-input/checkbox-input.component';
import { DatePickerComponent } from '@app/forms/date-picker/date-picker.component';
import { ImagePickerSingleComponent } from '@app/forms/image-picker-single/image-picker-single.component';
import { NumberInputComponent } from '@app/forms/number-input/number-input.component';
import { RadioButtonsInputComponent } from '@app/forms/radio-buttons-input/radio-buttons-input.component';
import { SelectInputComponent } from '@app/forms/select-input/select-input.component';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { TextInputModalComponent } from '@app/forms/text-input-modal/text-input-modal.component';
import { AlertService } from '@app/services/alert.service';
import { AnimalService, validateAnimalName } from '@app/services/animal.service';
import { AskSaveService } from '@app/services/ask-save.service';
import { CmsRequestService } from '@app/services/cms-request.service';
import { downloadImagesAsZip, safeFileName } from '@app/services/images-zip-download';
import { ModalService } from '@app/services/modal.service';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { AnimalFilter, AnimalFilterComponent, defaultAnimalFilter, matchesAnimalFilter } from '../animal-filter/animal-filter.component';
import { firstValueFrom } from 'rxjs';
import { CmsAnimal, SqlNullTimeNow } from 'sheltify-lib/cms-types';
import { AuthService } from '@app/services/auth.service';

type ColumnKey =
  | 'portrait' | 'animalKind' | 'race' | 'subTitle' | 'gender' | 'birthday' | 'weight' | 'shoulderHeight'
  | 'castrated' | 'freeRoamer' | 'description' | 'health' | 'homeFoundStatus' | 'homeFoundAt' | 'homeFoundText'
  | 'status' | 'where' | 'noAdoption' | 'patrons' | 'priority' | 'internalNote';

type SortKey = ColumnKey | 'name';
type SortValue = string | number | null;

interface AnimalColumn {
  key: ColumnKey;
  label: string;
  defaultVisible: boolean;
  /** Value to sort by. Columns without it are not sortable. */
  sortValue?: (animal: CmsAnimal) => SortValue;
}

/** Text fields that are edited in a modal because they are usually long. */
type LongTextField = 'Description' | 'Health' | 'InternalNote';

const visibleColumnsStorageKey = 'animal-table-visible-columns';

const homeFoundOrder: Record<CmsAnimal['HomeFoundStatus'], number> = { no: 0, requested: 1, yes: 2 };

const nullTimeValue = (time: { Valid: boolean, Time?: string | Date | null }) =>
  time?.Valid && time.Time ? new Date(time.Time).getTime() : null;
const nullBoolValue = (value: { Valid: boolean, Bool: boolean }) =>
  value?.Valid ? Number(value.Bool) : null;

@Component({
  selector: 'app-animal-table',
  imports: [
    CheckboxInputComponent,
    RadioButtonsInputComponent,
    AnimalFilterComponent,
    ImagePickerSingleComponent,
    RouterLink,
    BtIconComponent,
    NumberInputComponent,
    TextInputComponent,
    SelectInputComponent,
    DatePickerComponent,
  ],
  templateUrl: './animal-table.component.html',
  styleUrl: './animal-table.component.scss',
})
export class AnimalTableComponent implements OnInit {
  readonly isReadonly = inject(AuthService).isReadonly;
  private animalService = inject(AnimalService);
  protected tenantConfigurationService = inject(TenantConfigurationService);
  protected askSaveService = inject(AskSaveService);
  protected modalService = inject(ModalService);
  protected cmsRequestService = inject(CmsRequestService);
  private alertService = inject(AlertService);

  search = signal('');
  filter = signal<AnimalFilter>(defaultAnimalFilter);

  animalKinds = signal<string[]>(['alle']);
  selectedAnimalKind = model<string>('alle');

  animalStatusGroups = signal<string[][]>([]);

  /** IDs of the animals whose images are being downloaded */
  downloadingImages = signal<ReadonlySet<string>>(new Set());

  /** All columns except the name, which is always shown and not editable. */
  private readonly allColumns: AnimalColumn[] = [
    { key: 'portrait', label: 'Bild', defaultVisible: true },
    { key: 'animalKind', label: 'Art', defaultVisible: false, sortValue: a => a.AnimalKind ?? null },
    { key: 'race', label: 'Rasse', defaultVisible: false, sortValue: a => a.Race },
    { key: 'subTitle', label: 'Untertitel', defaultVisible: false, sortValue: a => a.SubTitle },
    { key: 'gender', label: 'Geschlecht', defaultVisible: true, sortValue: a => a.Gender },
    { key: 'birthday', label: 'Geboren ca.', defaultVisible: false, sortValue: a => nullTimeValue(a.Birthday) },
    { key: 'weight', label: 'Gewicht (kg)', defaultVisible: false, sortValue: a => a.WeightKg || null },
    { key: 'shoulderHeight', label: 'Schulterhöhe (cm)', defaultVisible: true, sortValue: a => a.ShoulderHeightCm || null },
    { key: 'castrated', label: 'Kastriert', defaultVisible: true, sortValue: a => nullBoolValue(a.Castrated) },
    { key: 'freeRoamer', label: 'Freigänger', defaultVisible: false, sortValue: a => nullBoolValue(a.FreeRoamer) },
    { key: 'description', label: 'Beschreibung', defaultVisible: true },
    { key: 'health', label: 'Gesundheit', defaultVisible: false },
    { key: 'homeFoundStatus', label: 'Vermittlungsstatus', defaultVisible: true, sortValue: a => homeFoundOrder[a.HomeFoundStatus] ?? null },
    { key: 'homeFoundAt', label: 'Vermittelt am', defaultVisible: false, sortValue: a => nullTimeValue(a.HomeFoundAt) },
    { key: 'homeFoundText', label: 'Vermittelt - Text', defaultVisible: false, sortValue: a => a.HomeFoundText },
    { key: 'status', label: 'Status', defaultVisible: true, sortValue: a => a.Status },
    { key: 'where', label: 'Wo in Deutschland?', defaultVisible: false, sortValue: a => a.Where },
    { key: 'noAdoption', label: 'Keine Adoption', defaultVisible: false, sortValue: a => Number(a.NoAdoption) },
    { key: 'patrons', label: 'Paten', defaultVisible: false, sortValue: a => a.Patrons },
    { key: 'priority', label: 'Priorität', defaultVisible: false, sortValue: a => a.Priority },
    { key: 'internalNote', label: 'Kommentar (intern)', defaultVisible: false },
  ];

  /** Columns that make sense for this tenant. */
  availableColumns = computed(() => {
    const config = this.tenantConfigurationService.config();
    const hasAnimalKinds = this.animalKinds().filter(kind => kind !== 'alle').length > 1;
    return this.allColumns.filter(column => {
      switch (column.key) {
        case 'animalKind': return hasAnimalKinds;
        case 'race': return !!config?.AnimalFeatureRace;
        case 'noAdoption': return !!config?.AnimalFeatureNoAdoption;
        case 'patrons': return !!config?.AnimalFeaturePatrons;
        case 'status': return this.animalStatusGroups().length > 0;
        default: return true;
      }
    });
  });

  visibleColumnKeys = signal<Set<ColumnKey>>(this.loadVisibleColumns());
  visibleColumns = computed(() => this.availableColumns().filter(column => this.visibleColumnKeys().has(column.key)));

  sort = signal<{ key: SortKey, direction: 1 | -1 } | null>(null);

  animalList = computed(() => {
    const filtered = this.animalService.animals().filter(animal => {
      const matchesSearch = animal.Name?.toLowerCase().includes(this.search().toLowerCase());
      const matchesAnimalKind = this.selectedAnimalKind() == 'alle' || this.selectedAnimalKind() == animal.AnimalKind;
      return matchesSearch && matchesAnimalKind && matchesAnimalFilter(animal, this.filter());
    });

    // Note: edits mutate the animals in place and don't re-trigger this computed,
    // so rows don't jump around while their sorted value is being edited.
    const sort = this.sort();
    const getValue = sort && this.sortValueGetter(sort.key);
    if (!sort || !getValue) return filtered;
    return [...filtered].sort((a, b) => compareSortValues(getValue(a), getValue(b), sort.direction));
  })

  constructor() {
    this.tenantConfigurationService.animalKinds().then(animalKinds => this.animalKinds.set(['alle', ...animalKinds]));
    this.animalService.reloadAnimals();
    this.askSaveService.registerSaveHandler(ids => this.saveDirtyAnimals(ids), inject(DestroyRef));
  }

  async ngOnInit() {
    this.animalStatusGroups.set(await this.tenantConfigurationService.animalStatusGroups())
    this.animalKinds.set(await this.tenantConfigurationService.animalKinds());
  }

  // --- columns -------------------------------------------------------------

  private readonly dialog = inject(Dialog);
  private readonly viewContainerRef = inject(ViewContainerRef);
  private readonly columnPicker = viewChild.required<TemplateRef<unknown>>('columnPicker');
  private columnPickerRef?: DialogRef<unknown, unknown>;

  openColumnPicker() {
    this.columnPickerRef = this.dialog.open(this.columnPicker(), {
      panelClass: 'modal-lg',
      viewContainerRef: this.viewContainerRef,
      autoFocus: 'dialog',
      ariaLabel: 'Spalten auswählen',
    });
  }

  closeColumnPicker() {
    this.columnPickerRef?.close();
  }

  isColumnVisible(key: ColumnKey): boolean {
    return this.visibleColumnKeys().has(key);
  }

  toggleColumn(key: ColumnKey, visible: boolean) {
    const keys = new Set(this.visibleColumnKeys());
    visible ? keys.add(key) : keys.delete(key);
    this.setVisibleColumns(keys);
  }

  resetColumns() {
    this.setVisibleColumns(new Set(this.allColumns.filter(c => c.defaultVisible).map(c => c.key)));
  }

  private setVisibleColumns(keys: Set<ColumnKey>) {
    this.visibleColumnKeys.set(keys);
    try {
      localStorage.setItem(visibleColumnsStorageKey, JSON.stringify([...keys]));
    } catch {
      // storage not available - the choice just isn't remembered
    }
  }

  private loadVisibleColumns(): Set<ColumnKey> {
    try {
      const stored = localStorage.getItem(visibleColumnsStorageKey);
      if (stored) return new Set(JSON.parse(stored) as ColumnKey[]);
    } catch {
      // ignore invalid or unavailable storage
    }
    return new Set(this.allColumns.filter(c => c.defaultVisible).map(c => c.key));
  }

  // --- sorting -------------------------------------------------------------

  isSortable(key: SortKey): boolean {
    return !!this.sortValueGetter(key);
  }

  /** Cycles through ascending, descending and unsorted. */
  toggleSort(key: SortKey) {
    const current = this.sort();
    if (current?.key !== key) {
      this.sort.set({ key, direction: 1 });
    } else if (current.direction === 1) {
      this.sort.set({ key, direction: -1 });
    } else {
      this.sort.set(null);
    }
  }

  sortIndicator(key: SortKey): string {
    const sort = this.sort();
    if (sort?.key !== key) return '';
    return sort.direction === 1 ? '▲' : '▼';
  }

  private sortValueGetter(key: SortKey): ((animal: CmsAnimal) => SortValue) | undefined {
    if (key === 'name') return animal => animal.Name;
    return this.allColumns.find(column => column.key === key)?.sortValue;
  }

  // --- editing -------------------------------------------------------------

  setStatus(animal: CmsAnimal, status: string, active: boolean) {
    this.setDirty(animal);
    this.animalService.setStatus(animal, status, active, this.animalStatusGroups())
  }

  setExclusiveStatus(animal: CmsAnimal, group: string[], status: string | undefined) {
    this.setDirty(animal);
    this.animalService.setExclusiveStatus(animal, group, status, this.animalStatusGroups());
  }

  activeStatusIn(animal: CmsAnimal, group: string[]): string | undefined {
    return this.animalService.activeStatusIn(animal, group);
  }

  onHomeFoundStatusChange(animal: CmsAnimal, status: string | undefined) {
    if (status === 'yes' && !animal.HomeFoundAt?.Valid) {
      animal.HomeFoundAt = SqlNullTimeNow();
    }
  }

  async editLongText(animal: CmsAnimal, field: LongTextField, label: string) {
    const text = await this.modalService.openFinishable(TextInputModalComponent, {
      label,
      presetText: animal[field] ?? '',
      long: true,
    }, 'modal-lg', true);
    if (text === undefined || text === animal[field]) return;
    animal[field] = text;
    this.setDirty(animal);
  }

  setDirty(animal: CmsAnimal) {
    this.askSaveService.markDirty(animal.ID);
  }

  private async saveDirtyAnimals(ids: string[]): Promise<boolean> {
    const unsavedAnimals = this.animalService.animals().filter(animal => ids.includes(animal.ID));
    return this.saveAnimals(unsavedAnimals);
  }

  private async saveAnimals(unsavedAnimals: CmsAnimal[]): Promise<boolean> {
    let allSaved = true;
    for (const unsavedAnimal of unsavedAnimals) {
      try {
        await this.animalService.save(unsavedAnimal, false);
        this.askSaveService.cleanId(unsavedAnimal.ID);
      } catch (error) {
        console.error(error);
        allSaved = false;
      }
    }
    return allSaved;
  }


  async deleteAnimal(animal: CmsAnimal) {
    if (!await this.alertService.confirmDelete(`Tier „${animal.Name}“`)) return;

    await firstValueFrom(this.cmsRequestService.deleteAnimals([animal.ID]));
    this.askSaveService.cleanId(animal.ID);
    await this.animalService.reloadAnimals();
  }

  async downloadImages(animal: CmsAnimal) {
    if (this.downloadingImages().has(animal.ID)) return;
    this.downloadingImages.update(ids => new Set(ids).add(animal.ID));
    try {
      const media = await firstValueFrom(this.cmsRequestService.getMediaByAnimalIDs([animal.ID]));
      const images = (media ?? []).filter(image => !image.NonImage);
      if (images.length === 0) {
        this.alertService.openToast(`${animal.Name} ist keinem Bild zugeordnet.`, 'Bilder herunterladen');
        return;
      }
      const failed = await downloadImagesAsZip(images, `${safeFileName(animal.Name, 'Tier')} - Bilder.zip`);
      if (failed.length > 0) {
        const names = failed.map(image => image.OriginalFileName || image.ID).join(', ');
        this.alertService.openToast(`${failed.length} von ${images.length} Bildern konnten nicht geladen werden: ${names}`, 'Bilder herunterladen', 'warning');
      }
    } finally {
      this.downloadingImages.update(ids => {
        const remaining = new Set(ids);
        remaining.delete(animal.ID);
        return remaining;
      });
    }
  }

  async newAnimal() {

    const name = (await this.modalService.openFinishable(TextInputModalComponent, {
      label: "Name eingeben",
      validate: validateAnimalName,
    }))?.trim();
    if (!name) return;

    const useDefaultAnimalKind = await this.tenantConfigurationService.useDefaultAnimalKind();

    const animal = createNewAnimal(name, useDefaultAnimalKind);

    await firstValueFrom(this.cmsRequestService.saveAnimal(animal));
    await this.animalService.reloadAnimals();
  }
}

function compareSortValues(a: SortValue, b: SortValue, direction: 1 | -1): number {
  const aEmpty = a === null || a === undefined || a === '';
  const bEmpty = b === null || b === undefined || b === '';
  if (aEmpty || bEmpty) return aEmpty === bEmpty ? 0 : aEmpty ? 1 : -1;
  const result = typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), 'de', { numeric: true, sensitivity: 'base' });
  return result * direction;
}
