import { Component, input, model, ChangeDetectionStrategy, computed, OnDestroy, signal, viewChild, ElementRef } from '@angular/core';
import { InputBaseComponent } from '@app/forms/input-base.component';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';

@Component({
  selector: 'app-number-input',
  imports: [BtIconComponent],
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

  private inputElement = viewChild.required<ElementRef<HTMLInputElement>>('inputElement');

  canStep(direction: 1 | -1): boolean {
    const value = this.twoWayModel() ?? 0;
    return direction > 0 ? value < this.max() : value > this.min();
  }

  step(direction: 1 | -1) {
    if (this.locked()) return;
    const current = this.twoWayModel() ?? 0;
    const decimals = Math.max(this.decimals(this.stepSize()), this.decimals(current));
    const next = Number((current + direction * this.stepSize()).toFixed(decimals));
    const clamped = Math.min(this.max(), Math.max(this.min(), next));
    if (clamped === current && !this.error()) return;

    this.markDirty();
    this.setError(undefined);
    this.twoWayModel.set(clamped);
    // The input may still show invalid text while the model kept its last valid value.
    this.inputElement().nativeElement.value = this.displayValue();
  }

  private decimals(value: number): number {
    return String(value).split('.')[1]?.length ?? 0;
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
