import { Directive, ElementRef, inject, output, signal } from '@angular/core';

@Directive({
  selector: '[appFileDrop]',
  host: {
    '[class.fileover]': 'fileOver()',
    '(dragover)': 'onDragOver($event)',
    '(dragleave)': 'onDragLeave($event)',
    '(drop)': 'onDrop($event)',
  },
})
export class FileDropDirective {
  filesDropped = output<FileList>();
  filesHovered = output<boolean>();

  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly fileOver = signal(false);

  protected onDragOver(event: DragEvent) {
    // otherwise the browser would open the dropped file
    event.preventDefault();
    event.stopPropagation();
    this.fileOver.set(true);
    this.filesHovered.emit(true);
  }

  protected onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    // also fired when the pointer moves between child elements
    if (event.relatedTarget instanceof Node && this.host.contains(event.relatedTarget)) return;
    this.fileOver.set(false);
    this.filesHovered.emit(false);
  }

  protected onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.fileOver.set(false);
    if (event.dataTransfer?.files.length) {
      this.filesDropped.emit(event.dataTransfer.files);
    }
    this.filesHovered.emit(false);
  }
}
