import { Component, ChangeDetectionStrategy } from '@angular/core';
import { FinishableDialog } from '@app/services/modal.service';

export type AlertChoice = 'ok' | 'ja' | 'nein' | 'abbrechen' | 'löschen';

@Component({
  selector: 'app-alert',
  imports: [],
  templateUrl: './alert.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './alert.component.scss'
})
export class AlertComponent extends FinishableDialog<{choice: AlertChoice, option?: string}> {
  title = '';
  message = '';
  type: 'info' | 'error' | 'warning' | '' = '';
  buttons: AlertChoice[] = [];
  options?: string[];
  optionTranslations?: string[];

  buttonClass(button: AlertChoice): string {
    if (button == 'löschen') return 'red';
    return button == 'ja' || button == 'ok' ? 'primary' : 'secondary';
  }

  onButtonClicked(button: AlertChoice) {
    this.finishWith({choice: button});
  }

  selectOption(option: string) {
    this.finishWith({choice: 'ok', option});
  }
}
