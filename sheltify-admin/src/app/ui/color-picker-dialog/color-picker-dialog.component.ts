import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { FinishableDialog } from '@app/services/modal.service';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';

export const tagColors = ['#f4a259', '#e76f51', '#e9c46a', '#8ab17d', '#2a9d8f', '#6cb4ee', '#9b8ce0', '#e98ab5', '#b0a8a0'];

@Component({
  selector: 'app-color-picker-dialog',
  imports: [BtIconComponent],
  templateUrl: './color-picker-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './color-picker-dialog.component.scss'
})
export class ColorPickerDialogComponent extends FinishableDialog<string> {
  title = 'Farbe auswählen';
  presets: string[] = tagColors;

  private selected = signal<string | null>(null);

  set initialColor(color: string) {
    this.selected.set(color);
  }

  color = () => this.selected() ?? this.presets[0] ?? '#496de1';

  isCustom = () => !this.presets.includes(this.color().toLowerCase());

  select(color: string) {
    this.selected.set(color);
  }

  submit() {
    this.finishWith(this.color());
  }
}
