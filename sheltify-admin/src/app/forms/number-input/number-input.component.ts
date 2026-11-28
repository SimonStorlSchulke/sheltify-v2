import { Component, input, model, ChangeDetectionStrategy, computed, OnDestroy, signal } from '@angular/core';
import { InputBaseComponent } from '@app/forms/input-base.component';

@Component({
  selector: 'app-number-input',
  imports: [],
  templateUrl: './number-input.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['../form-base.component.scss', './number-input.component.scss']
})
export class NumberInputComponent extends InputBaseComponent implements OnDestroy {
  placeholder = input<string>();
  long = input<boolean>(false);
  twoWayModel = model<number | undefined>(undefined);
  min = input<number>(0);
  max = input<number>(100);
  stepSize = input<number>(1);
  integer = input<boolean>(false);
  /** Names the field in error messages when it has no visible label. */
  fieldName = input<string>();
  /** For values stored as 0 when unknown: 0 is shown as an empty field and an empty field is stored as 0. */
  zeroMeansUnknown = input<boolean>(false);

  /** Invalid input is shown but not written to the model. */
  error = signal<string | undefined>(undefined);

  displayValue = computed(() => {
    const value = this.twoWayModel();
    if (value === undefined || value === null) return '';
    if (value === 0 && this.zeroMeansUnknown()) return '';
    return String(value).replace('.', ',');
  });

  onInput(event: Event) {
    this.markDirty();
    const text = (event.target as HTMLInputElement).value.trim();
    if (text === '') {
      this.setError(undefined);
      this.twoWayModel.set(this.zeroMeansUnknown() ? 0 : undefined);
      return;
    }

    const value = this.parse(text);
    const error = this.validate(value);
    this.setError(error);
    if (!error) this.twoWayModel.set(value);
  }

  ngOnDestroy() {
    this.setError(undefined);
  }

  private parse(text: string): number {
    return /^-?\d+([.,]\d+)?$/.test(text) ? parseFloat(text.replace(',', '.')) : NaN;
  }

  private validate(value: number): string | undefined {
    if (Number.isNaN(value)) return this.integer() ? 'Bitte eine ganze Zahl eingeben' : 'Bitte eine Zahl eingeben (z.B. 12,5)';
    if (this.integer() && !Number.isInteger(value)) return 'Bitte eine ganze Zahl eingeben';
    if (value === 0 && this.zeroMeansUnknown()) return 'Leer lassen, wenn unbekannt';
    if (value < this.min()) return `Mindestens ${this.min()}`;
    if (value > this.max()) return `Höchstens ${this.max()}`;
    return undefined;
  }

  private setError(error: string | undefined) {
    this.error.set(error);
    this.askSaveService.setInvalid(this.fieldKey, error ? (this.fieldName() ?? (this.label() || this.idName())) : undefined);
  }

  private readonly fieldKey = Symbol();
}
