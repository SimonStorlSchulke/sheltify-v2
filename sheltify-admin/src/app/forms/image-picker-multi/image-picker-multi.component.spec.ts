import { TestBed } from '@angular/core/testing';
import { ModalService } from '@app/services/modal.service';
import { CmsImage } from 'sheltify-lib/cms-types';
import { ImagePickerMultiComponent } from './image-picker-multi.component';

describe('ImagePickerMultiComponent', () => {
  it('emits the images again after one of them was edited', async () => {
    const openFinishable = async (_: unknown, inputs: { openedAsModalImage: CmsImage }) => {
      inputs.openedAsModalImage.Title = 'Neu';
    };
    TestBed.overrideComponent(ImagePickerMultiComponent, { set: { template: '', imports: [] } });
    TestBed.configureTestingModule({ providers: [{ provide: ModalService, useValue: { openFinishable } }] });
    const fixture = TestBed.createComponent(ImagePickerMultiComponent);
    const images = [{ ID: '1', Title: 'Alt' } as CmsImage];
    fixture.componentRef.setInput('twoWayModel', images);
    const emitted: string[][] = [];
    fixture.componentInstance.twoWayModel.subscribe(value => emitted.push(value.map(image => image.Title)));

    await fixture.componentInstance.editImage(images[0]);

    expect(emitted).toEqual([['Neu']]);
  });
});
