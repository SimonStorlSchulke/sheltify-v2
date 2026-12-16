import { Component, inject, input, output, ChangeDetectionStrategy } from '@angular/core';
import { SqlNullTime } from 'sheltify-lib/cms-types';
import { AskSaveService } from '@app/services/ask-save.service';
import { AuthService } from '@app/services/auth.service';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';

@Component({
  selector: 'app-manage-entry-buttons',
  imports: [BtIconComponent],
  templateUrl: './manage-entry-buttons.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './manage-entry-buttons.component.scss',
})
export class ManageEntryButtonsComponent {
  readonly isReadonly = inject(AuthService).isReadonly;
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
