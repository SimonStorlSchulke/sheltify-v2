import { DatePipe } from '@angular/common';
import { Component, input, Input, output, inject, ChangeDetectionStrategy, DestroyRef } from '@angular/core';
import { AskSaveService, markDirtyOnChange } from '@app/services/ask-save.service';
import { firstValueFrom } from 'rxjs';
import { CmsHomeFoundEntry } from 'sheltify-lib/cms-types';
import { TextEditorComponent } from '@app/editor/text-editor/text-editor.component';
import { ImagePickerMultiComponent } from '@app/forms/image-picker-multi/image-picker-multi.component';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { AlertService } from '@app/services/alert.service';
import { CmsRequestService } from '@app/services/cms-request.service';
import { AuthService } from '@app/services/auth.service';

@Component({
  selector: 'app-home-found-editor',
  imports: [
    DatePipe,
    ImagePickerMultiComponent,
    TextEditorComponent,
    TextInputComponent
  ],
  templateUrl: './home-found-editor.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './home-found-editor.component.scss',
})
export class HomeFoundEditorComponent {
  readonly isReadonly = inject(AuthService).isReadonly;
  private alertService = inject(AlertService);
  private cmsRequestService = inject(CmsRequestService);
  protected askSaveService = inject(AskSaveService);

  entry = input.required<CmsHomeFoundEntry>();

  modified = output<void>();
  deleted = output<void>();

  constructor() {
    this.askSaveService.registerSaveHandler(() => this.save(), inject(DestroyRef));
    markDirtyOnChange(() => this.entry());
  }

  async save(): Promise<boolean> {
    try {
      await firstValueFrom(this.cmsRequestService.saveHomeFoundEntry(this.entry()));
    } catch {
      return false;
    }
    this.modified.emit();
    return true;
  }

  async delete() {
    if (!await this.alertService.confirmDelete(`Rückmeldung zu „${this.entry().AnimalName}“`)) return;
    await firstValueFrom(this.cmsRequestService.deleteHomeFoundEntries([this.entry().ID]));
    this.askSaveService.clean();
    this.deleted.emit();
  }
}
