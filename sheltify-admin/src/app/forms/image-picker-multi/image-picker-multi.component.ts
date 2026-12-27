import { CdkDrag, CdkDragDrop, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { Component, inject, model, ChangeDetectionStrategy } from '@angular/core';
import { ModalService } from '@app/services/modal.service';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { CmsImage } from 'sheltify-lib/cms-types';
import { InputBaseComponent } from '@app/forms/input-base.component';
import { ImageEditorComponent } from '@app/media-library/image-editor/image-editor.component';
import { MediaLibraryComponent } from '@app/media-library/media-library.component';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { CmsImageDirective } from '@app/ui/cms-image.directive';
import { bootstrapCardImage, bootstrapPlus } from '@ng-icons/bootstrap-icons'

@Component({
  selector: 'app-image-picker-multi',
  imports: [CmsImageDirective, NgIcon, CdkDropList, CdkDrag, BtIconComponent],
  providers: [provideIcons({bootstrapCardImage, bootstrapPlus})],
  templateUrl: './image-picker-multi.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['../form-base.component.scss', './image-picker-multi.component.scss']
})
export class ImagePickerMultiComponent extends InputBaseComponent {
  twoWayModel = model<CmsImage[]>([]);

  private modalService = inject(ModalService);

  async addImage() {
    this.markDirty();
    const images = await this.modalService.openFinishable(MediaLibraryComponent, {
      isPicker: true,
      pickMultiple: true,
      preselectedAnimals: MediaLibraryComponent.contextAnimals(),
    }, 'modal-fullscreen');
    if(!images) return;
    this.twoWayModel.set([...this.twoWayModel()!, ...images]);
  }

  removeImage(index: number) {
    this.markDirty();
    this.twoWayModel().splice(index, 1);
  }

  dropImage(event: CdkDragDrop<unknown>) {
    if (event.previousIndex === event.currentIndex) return;
    this.markDirty();
    const newArr = [...this.twoWayModel()];
    moveItemInArray(newArr, event.previousIndex, event.currentIndex);
    this.twoWayModel.set(newArr);
  }

  async editImage(image: CmsImage) {
    await this.modalService.openFinishable(ImageEditorComponent, {openedAsModalImage: image});
    // the editor changes the image itself, only a new array shows it here and in the preview
    this.twoWayModel.set([...this.twoWayModel()]);
  }
}
