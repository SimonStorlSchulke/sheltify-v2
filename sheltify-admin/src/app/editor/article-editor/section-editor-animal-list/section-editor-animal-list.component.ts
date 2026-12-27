import { Component, input, OnInit, output, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RadioButtonsInputComponent } from '@app/forms/radio-buttons-input/radio-buttons-input.component';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { SectionAnimalList } from 'sheltify-lib/article-types';
import { NumberInputComponent } from '@app/forms/number-input/number-input.component';
import { RangeInputComponent } from '@app/forms/range-input/range-input.component';
import { SelectInputComponent } from '@app/forms/select-input/select-input.component';
import { TempDataLoader } from '@app/editor/article-editor/temp-data-loader';
import { AnimalBubbleStatiInputComponent } from '@app/editor/article-editor/animal-bubble-stati-input/animal-bubble-stati-input.component';
import { AnimalOrderListsComponent } from '@app/editor/article-editor/animal-order-lists/animal-order-lists.component';

@Component({
  selector: 'app-section-editor-animal-list',
  imports: [
    RangeInputComponent,
    FormsModule,
    SelectInputComponent,
    NumberInputComponent,
    RadioButtonsInputComponent,
    AnimalOrderListsComponent,
    AnimalBubbleStatiInputComponent,
  ],
  templateUrl: './section-editor-animal-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SectionEditorAnimalListComponent implements OnInit {
  tenantConfigurationService = inject(TenantConfigurationService);
  animalStati: string[] = [];

  section = input.required<SectionAnimalList>();
  triggerRerender = output<void>();

  readonly tempDataLoader = new TempDataLoader(this.section, () => this.triggerRerender.emit());

  ngOnInit() {
    this.tenantConfigurationService.animalStati().then(stati => this.animalStati = stati);
    // usually already loaded together with the article (and reloaded when the editor closes)
    if (!this.section().TempFoundAnimals?.length) this.tempDataLoader.load();
  }
}
