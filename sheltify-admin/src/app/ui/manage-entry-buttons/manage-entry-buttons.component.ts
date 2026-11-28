import { Component, inject, input, output, ChangeDetectionStrategy } from '@angular/core';
import { SqlNullTime } from 'sheltify-lib/dist/cms-types';
import { AskSaveService } from '@app/services/ask-save.service';

@Component({
  selector: 'app-manage-entry-buttons',
  imports: [],
  templateUrl: './manage-entry-buttons.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './manage-entry-buttons.component.scss',
})
export class ManageEntryButtonsComponent {
  entry = input<{PublishedAt?: SqlNullTime}>();
  /** Disables publishing and tells why. */
  publishBlockedReason = input<string>();
  togglePublished = output();
  delete = output();
  private askSaveService = inject(AskSaveService);

  dirty = this.askSaveService.dirty;
  saving = this.askSaveService.saving;

  triggerSave() {
    this.askSaveService.save();
  }
}
