import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, ElementRef, input, signal, viewChild } from '@angular/core';

/** Button that opens a floating panel. The button's content is marked with [dropdownLabel], everything else goes into the panel. */
@Component({
  selector: 'app-dropdown',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin],
  templateUrl: './dropdown.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './dropdown.component.scss'
})
export class DropdownComponent {
  /** Accessible name and tooltip of buttons that only show an icon. */
  buttonTitle = input<string>();
  highlighted = input<boolean>(false);

  open = signal(false);

  private panel = viewChild<ElementRef<HTMLElement>>('panel');

  readonly positions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
  ];

  close() {
    this.open.set(false);
  }

  focusSearch() {
    // on touch devices the on-screen keyboard would cover the panel
    if (matchMedia('(pointer: coarse)').matches) return;
    setTimeout(() => this.panel()?.nativeElement
      .querySelector<HTMLInputElement>('input[type=search]')?.focus({ preventScroll: true }));
  }
}
