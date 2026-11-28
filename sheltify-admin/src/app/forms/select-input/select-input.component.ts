import { Component, computed, input, model, output, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgSelectComponent } from '@ng-select/ng-select';
import { InputBaseComponent } from '@app/forms/input-base.component';

interface SelectItem {
  value: string;
  label: string;
}

@Component({
  selector: 'app-select-input',
  imports: [
    NgSelectComponent,
    FormsModule,
  ],
  templateUrl: './select-input.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['../form-base.component.scss', './select-input.component.scss']
})
export class SelectInputComponent extends InputBaseComponent {
  placeholder = input<string>('');
  twoWayModel = model<string | undefined>('');
  onInputChange = output<string | undefined>();
  options = input.required<string[]>();
  optionTranslations = input<Record<string, string> | undefined>(undefined);
  clearable = input<boolean>(true);
  notFoundText = input<string>('Keine Einträge');
  /** Lets the user type a new option, offered with this text. */
  addOptionText = input<string>();
  optionAdded = output<string>();

  items = computed<SelectItem[]>(() => {
    const translations = this.optionTranslations();
    return this.options().map(option => ({value: option, label: translations?.[option] || option}));
  });

  addItem = (term: string): SelectItem => ({value: term.trim(), label: term.trim()});

  onAdd(item: SelectItem) {
    if (!this.options().includes(item.value)) this.optionAdded.emit(item.value);
  }

  /** ng-select treats '' as a selected value, so an empty model is passed as null and stored as ''. */
  onInput(value: string | null) {
    this.twoWayModel.set(value ?? '');
    this.markDirty();
    this.onInputChange.emit(this.twoWayModel());
  }
}
