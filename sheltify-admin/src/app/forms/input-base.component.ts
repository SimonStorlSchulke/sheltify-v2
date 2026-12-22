import { Component, computed, inject, input, ModelSignal, ChangeDetectionStrategy } from '@angular/core';
import { AlertService } from '@app/services/alert.service';
import { AskSaveService } from '@app/services/ask-save.service';
import { IS_READONLY } from '@app/services/readonly';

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

  /** Content inputs are locked for users who may not edit them. Inputs that don't edit content (search fields) stay usable. */
  private isReadonly = inject(IS_READONLY);
  locked = computed(() => this.tracksChanges() && this.isReadonly());

  markDirty() {
    if (!this.tracksChanges()) return;
    this.askSaveService.markDirty(this.editedId());
  }

  showExplanation() {
    this.alertService.openAlert(this.label(), this.explanation()!)
  }
}
