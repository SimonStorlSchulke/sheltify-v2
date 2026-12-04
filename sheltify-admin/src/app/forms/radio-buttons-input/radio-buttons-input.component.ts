import { Component, input, model, ChangeDetectionStrategy } from '@angular/core';
import { InputBaseComponent } from '@app/forms/input-base.component';

@Component({
  selector: 'app-radio-buttons-input',
  imports: [],
  templateUrl: './radio-buttons-input.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['../form-base.component.scss']
})
export class RadioButtonsInputComponent extends InputBaseComponent{

  options = input.required<string[]>();
  multiSelect = input(false);
  optionImages = input<string[]>();
  optionTranslations = input<string[]>([]);
  /** Clicking the selected option again clears the selection. */
  deselectable = input(false);

  twoWayModel = model<string | undefined>(undefined);
  twoWayModelMulti = model<string[] | undefined>(undefined);

  onInput(option: string) {
    this.markDirty();

    if(this.multiSelect()) {
      const current = this.twoWayModelMulti() ?? [];
      if (current.includes(option)) {
        this.twoWayModelMulti.set(current.filter(o => o !== option));
      } else {
        this.twoWayModelMulti.set([...current, option]);
      }
    } else if (this.deselectable() && this.twoWayModel() === option) {
      this.twoWayModel.set(undefined);
    } else {
      this.twoWayModel.set(option);
    }
  }
}
