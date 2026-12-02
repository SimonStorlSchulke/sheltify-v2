import { Component, computed, inject, input, ModelSignal, ChangeDetectionStrategy } from '@angular/core';
import { AlertService } from '@app/services/alert.service';
import { AskSaveService } from '@app/services/ask-save.service';
import { AuthService } from '@app/services/auth.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '',
})
export abstract class InputBaseComponent {
  idName = input.required<string>();
  explanation = input<string>();
  label = input.required<string>();
  editedId = input<string>();
  /** Off for inputs that don't edit content, like search fields. */
  tracksChanges = input<boolean>(true);

  abstract twoWayModel: ModelSignal<any>;

  private alertService = inject(AlertService);
  askSaveService = inject(AskSaveService);

  /** Content inputs are locked for readonly users. Inputs that don't edit content (search fields) stay usable. */
  private isReadonly = inject(AuthService).isReadonly;
  locked = computed(() => this.tracksChanges() && this.isReadonly());

  markDirty() {
    if (!this.tracksChanges()) return;
    this.askSaveService.markDirty(this.editedId());
  }

  showExplanation() {
    this.alertService.openAlert(this.label(), this.explanation()!)
  }
}
