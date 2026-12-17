import { Component, input, ChangeDetectionStrategy, output, computed } from '@angular/core';
import { CmsImage, CmsImagesSize } from 'sheltify-lib/cms-types';
import { isSvgImage } from 'sheltify-lib/image-utils';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { CmsImageDirective } from '@app/ui/cms-image.directive';

@Component({
  selector: 'app-media-entry',
  imports: [
    CmsImageDirective,
    BtIconComponent
  ],
  templateUrl: './media-entry.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './media-entry.component.scss',
  host: {
    tabindex: '0',
    '[attr.title]': 'media().Title',
    '[class.selected]': 'selected()',
    '[class.active]': 'active()',
    '[class.select-mode]': 'selectMode()',
  },
})
export class MediaEntryComponent {
  media = input.required<CmsImage>();
  imageSize = input<CmsImagesSize>('thumbnail');
  showTitle = input<boolean>(true);

  selected = input<boolean>(false);
  /** Marks media that are used nowhere */
  unused = input<boolean>(false);
  active = input<boolean>(false);
  /** Offers a checkbox to select the entry, visible on hover */
  selectable = input<boolean>(false);
  /** Keeps the checkbox visible */
  selectMode = input<boolean>(false);

  checkToggled = output<void>();

  /** Uploaded today and not used anywhere yet */
  isNew = computed(() => {
    const createdAt = this.media()?.CreatedAt;
    if (!this.unused() || !createdAt) return false;
    return new Date(createdAt).toDateString() === new Date().toDateString();
  });

  isSvgImage = isSvgImage;
}
