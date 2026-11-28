import { Component, ElementRef, HostListener, input, viewChild, ChangeDetectionStrategy, signal } from '@angular/core';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { FinishableDialog } from '@app/services/modal.service';

@Component({
  selector: 'app-text-input-modal',
  imports: [
  ],
  templateUrl: './text-input-modal.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './text-input-modal.component.scss',
})
export class TextInputModalComponent extends FinishableDialog<string>{
  label = '';
  placeHolder = '';
  presetText = '';
  long = false;
  /** Returns an error message to keep the dialog open, or undefined to accept the value. */
  validate?: (value: string) => string | undefined;

  error = signal<string | undefined>(undefined);

  inputElement = viewChild<ElementRef<HTMLInputElement | HTMLTextAreaElement>>('input');

  @HostListener('window:keyup.enter', ['$event'])
  submit(_: Event) {
    if(this.long) return;
    this.finishWithInputValue();
  }

  finishWithInputValue() {
    const value = this.inputElement()?.nativeElement.value ?? '';
    const error = this.validate?.(value);
    this.error.set(error);
    if (error) {
      this.inputElement()?.nativeElement.focus();
      return;
    }
    this.finishWith(value);
  }
}
