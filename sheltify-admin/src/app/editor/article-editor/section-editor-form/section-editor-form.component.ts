import { Component, inject, input, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { type SectionForm, } from 'sheltify-lib/article-types';
import { AlertService } from '@app/services/alert.service';
import { AuthService } from '@app/services/auth.service';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { AlertChoice } from '@app/ui/alert/alert.component';
import { TextInputComponent } from "@app/forms/text-input/text-input.component";
import { CheckboxInputComponent } from "@app/forms/checkbox-input/checkbox-input.component";
import { SelectInputComponent } from "@app/forms/select-input/select-input.component";
import { TextEditorComponent } from "@app/editor/text-editor/text-editor.component";

@Component({
  selector: 'app-section-editor-form',
  imports: [FormsModule, TextInputComponent, CheckboxInputComponent, SelectInputComponent, TextEditorComponent],
  templateUrl: './section-editor-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './section-editor-form.component.scss',
})
export class SectionEditorFormComponent {

  section = input.required<SectionForm>();

  alertService = inject(AlertService);
  private tenantConfigurationService = inject(TenantConfigurationService);
  private readonly isReadonly = inject(AuthService).isReadonly;
  d = [''] as unknown as AlertChoice[]

  async add() {
    this.section().Content
      .Inputs.push({
        Type: 'text',
        Label: 'Neues Feld',
        Required: false,
      });
  }

  setRadioOptions(index: number, $event: string) {
    const input = this.section().Content.Inputs[index];
    input.RadioOptions = $event.split(',').map(o => o.trim());
  }

  setForwardMails($event: string) {
    this.section().Content.ForwardToEmails = $event.split(',').map(o => o.trim());
  }

  /** The backend only forwards submissions to allowed recipients, so addresses entered here are allowed automatically. */
  async allowForwardMails() {
    if (this.isReadonly()) return;
    const mails = (this.section().Content.ForwardToEmails ?? []).filter(m => /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(m));
    try {
      await this.tenantConfigurationService.addAllowedFormRecipientsAndSave(mails);
    } catch (e) {
      console.error('Could not add allowed form recipients', e);
    }
  }

  moveInputUp(index: number) {
    if (index <= 0) {
      return;
    }
    const inputs = this.section().Content.Inputs;
    [inputs[index - 1], inputs[index]] = [inputs[index], inputs[index - 1]];
  }

  moveInputDown(index: number) {
    const inputs = this.section().Content.Inputs;
    if (index >= inputs.length - 1) {
      return;
    }
    [inputs[index + 1], inputs[index]] = [inputs[index], inputs[index + 1]];
  }

  async deleteInput(index: number) {
    this.section().Content.Inputs.splice(index, 1);
  }
}
