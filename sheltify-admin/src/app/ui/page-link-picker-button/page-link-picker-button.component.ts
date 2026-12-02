import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { ModalService } from '@app/services/modal.service';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { PageLink, PageLinkPickerDialogComponent } from '@app/ui/page-link-picker-dialog/page-link-picker-dialog.component';

/** Icon button placed inside a link input that lets the user pick one of the pages ("Seiten"). */
@Component({
  selector: 'app-page-link-picker-button',
  imports: [BtIconComponent],
  template: `
    <button type="button" class="unstyled" title="Seite auswählen" aria-label="Seite auswählen"
            data-testid="btn-pick-page-link" (click)="pick()">
      <app-bt-icon name="FileEarmarkFill" size="s"/>
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './page-link-picker-button.component.scss',
})
export class PageLinkPickerButtonComponent {
  private modalService = inject(ModalService);

  picked = output<PageLink>();

  async pick() {
    const pageLink = await this.modalService.openFinishable(PageLinkPickerDialogComponent);
    if (pageLink) this.picked.emit(pageLink);
  }
}
