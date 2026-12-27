import { Component, computed, input, model, ChangeDetectionStrategy } from '@angular/core';
import { SqlNullTime, SqlNullTimeNull } from 'sheltify-lib/cms-types';
import { InputBaseComponent } from '@app/forms/input-base.component';

@Component({
  selector: 'app-date-picker',
  imports: [],
  templateUrl: './date-picker.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './date-picker.component.scss'
})
export class DatePickerComponent extends InputBaseComponent {
  /** The date as ISO string. Bind either this or `twoWayModelSqlNullTime`. */
  twoWayModelISOString = model<string | null>();
  twoWayModelSqlNullTime = model<SqlNullTime>();

  dateOnly = computed(() => {
    const nullTime = this.twoWayModelSqlNullTime();
    const isoString = nullTime ? (nullTime.Valid ? nullTime.Time : null) : this.twoWayModelISOString();
    return isoString ? new Date(isoString).toISOString().split('T')[0] : '';
  });

  onInput(event: Event) {
    const input = event.target as HTMLInputElement;
    // a partly typed date has no value yet, updating the model would clear the typed parts
    if (input.validity.badInput) return;
    this.markDirty();
    const date = input.valueAsDate;
    this.twoWayModelISOString.set(date?.toISOString());
    this.twoWayModelSqlNullTime.set(date ? { Valid: true, Time: date.toISOString() } : SqlNullTimeNull());
  }
}
