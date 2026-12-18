import { ChangeDetectionStrategy, Component, inject, input, OnDestroy, OnInit, output, signal } from '@angular/core';
import { AnimalBubbleStatiInputComponent } from '@app/editor/article-editor/animal-bubble-stati-input/animal-bubble-stati-input.component';
import { AnimalOrderListsComponent } from '@app/editor/article-editor/animal-order-lists/animal-order-lists.component';
import { loadSectionTempData } from '@app/editor/article-editor/section-temp-data';
import { CheckboxInputComponent } from '@app/forms/checkbox-input/checkbox-input.component';
import { NumberInputComponent } from '@app/forms/number-input/number-input.component';
import { RadioButtonsInputComponent } from '@app/forms/radio-buttons-input/radio-buttons-input.component';
import { SelectInputComponent } from '@app/forms/select-input/select-input.component';
import { CmsRequestService } from '@app/services/cms-request.service';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { debounceTime, Subject, Subscription } from 'rxjs';
import { SectionAnimalListDynamic } from 'sheltify-lib/article-types';

@Component({
  selector: 'app-section-editor-animal-list-dynamic',
  imports: [
    AnimalBubbleStatiInputComponent,
    AnimalOrderListsComponent,
    CheckboxInputComponent,
    NumberInputComponent,
    RadioButtonsInputComponent,
    SelectInputComponent,
  ],
  templateUrl: './section-editor-animal-list-dynamic.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SectionEditorAnimalListDynamicComponent implements OnInit, OnDestroy {
  private cmsRequestService = inject(CmsRequestService);
  tenantConfigurationService = inject(TenantConfigurationService);

  section = input.required<SectionAnimalListDynamic>();
  triggerRerender = output<void>();

  animalKinds = signal<string[]>([]);
  animalStati = signal<string[]>([]);

  private onInput = new Subject<void>();
  private updateSubscription?: Subscription;

  ngOnInit() {
    this.tenantConfigurationService.animalKinds().then(kinds => this.animalKinds.set(kinds));
    this.tenantConfigurationService.animalStati().then(stati => this.animalStati.set(stati));
    this.updateSubscription = this.onInput.pipe(debounceTime(600)).subscribe(() => this.updateAnimals());
    // usually already loaded together with the article (and reloaded when the editor closes)
    if (!this.section().TempAnimals?.length) this.updateAnimals();
  }

  ngOnDestroy() {
    this.updateSubscription?.unsubscribe();
  }

  async updateAnimals() {
    await loadSectionTempData(this.section(), this.cmsRequestService);
    this.triggerRerender.emit();
  }

  changed() {
    this.onInput.next();
  }

  setLimit(key: 'SizeSmallMaxCm' | 'SizeMediumMaxCm' | 'AgeAdultFromYears' | 'AgeSeniorFromYears', value: number | undefined) {
    if (value === undefined) return;
    this.section().Content[key] = value;
    this.changed();
  }
}
