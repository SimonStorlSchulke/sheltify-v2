import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { RadioButtonsInputComponent } from '@app/forms/radio-buttons-input/radio-buttons-input.component';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { bubbleStatusNoAdoption, bubbleStatusRequested, defaultAnimalBubbleStati } from 'sheltify-lib/animal-util';
import { AnimalCardOptions } from 'sheltify-lib/article-types';

/** Chooses the stati an animal list shows as bubbles on its animal cards. */
@Component({
  selector: 'app-animal-bubble-stati-input',
  imports: [RadioButtonsInputComponent],
  template: `
    <app-radio-buttons-input
      idName="bubbleStati"
      label="Stati als Bubbles auf den Tierkarten"
      explanation="Bei „in Deutschland“ wird stattdessen der Aufenthaltsort des Tiers angezeigt, falls eingetragen. Die Farben der Bubbles legt das Theme der Webseite fest."
      [options]="options()"
      [multiSelect]="true"
      [twoWayModelMulti]="selected()"
      (twoWayModelMultiChange)="select($event ?? [])"
    />
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AnimalBubbleStatiInputComponent implements OnInit {
  private tenantConfigurationService = inject(TenantConfigurationService);

  /** Edited in place */
  cardOptions = input.required<AnimalCardOptions>();
  /** Shown while `BubbleStati` is undefined, must match what the section's renderer shows then */
  defaultStati = input(defaultAnimalBubbleStati);
  cardOptionsChange = output<void>();

  private animalStati = signal<string[]>([]);

  options = computed(() => {
    const noAdoption = this.tenantConfigurationService.config()?.AnimalFeatureNoAdoption ? [bubbleStatusNoAdoption] : [];
    return [...new Set([bubbleStatusRequested, ...noAdoption, ...this.animalStati()])];
  });

  ngOnInit() {
    this.tenantConfigurationService.animalStati().then(stati => this.animalStati.set(stati));
  }

  private selectionChanged = signal(0);

  selected = computed(() => {
    this.selectionChanged();
    return this.cardOptions().BubbleStati ?? this.defaultStati().filter(status => this.options().includes(status));
  });

  select(stati: string[]) {
    this.cardOptions().BubbleStati = this.options().filter(status => stati.includes(status));
    this.selectionChanged.update(count => count + 1);
    this.cardOptionsChange.emit();
  }
}
