import { Service, inject } from '@angular/core';
import { ModalService } from '@app/services/modal.service';
import { AlertChoice, AlertComponent } from '@app/ui/alert/alert.component';
import { ToastComponent, ToastLevel } from '@app/ui/toast/toast.component';

@Service()
export class AlertService {
  private modalService = inject(ModalService);

  async openAlert(
    title: string,
    message: string,
    buttons: AlertChoice[] = ['ok'],
    type: AlertComponent['type'] = '',
  ): Promise<AlertChoice | undefined> {
    return (await this.modalService.openFinishable(AlertComponent, {
        title,
        message,
        buttons,
        type,
      }, 'modal-alert'
    ))?.choice;
  }

  async openErrorWithDetails(title: string, message: string, details: string): Promise<void> {
    await this.modalService.openFinishable(AlertComponent, {
        title,
        message,
        details,
        buttons: ['ok'],
        type: 'error',
      }, 'modal-alert'
    );
  }

  /** @param entry what gets deleted, e.g. 'Tier „Bello“' */
  async confirmDelete(entry: string): Promise<boolean> {
    const result = await this.openAlert(
      `${entry} löschen?`,
      'Das kann nicht rückgängig gemacht werden.',
      ['abbrechen', 'löschen'],
      'warning',
    );
    return result === 'löschen';
  }

  async openOptionsPrompt(title: string, message: string, options: string[], optionTranslations?: string[]): Promise<string | undefined> {
    return (await this.modalService.openFinishable(AlertComponent, {
        title,
        message,
        options,
        optionTranslations,
        buttons: ['abbrechen'],
      }, 'modal-alert'
    ))?.option;
  }

  openToast(message: string, title: string = '', level: ToastLevel = 'info') {
    this.modalService.open(ToastComponent, {
        title,
        message,
        level,
      }, 'modal-toast',
      false,
    )
  }
}
