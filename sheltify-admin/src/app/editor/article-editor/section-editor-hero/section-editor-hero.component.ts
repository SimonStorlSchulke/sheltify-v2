import { ChangeDetectorRef, Component, inject, input, ChangeDetectionStrategy } from '@angular/core';
import { HeroSlide, SectionHero } from 'sheltify-lib/article-types';
import { CmsImage } from 'sheltify-lib/cms-types';
import { ImagePickerSingleComponent } from '@app/forms/image-picker-single/image-picker-single.component';
import { NumberInputComponent } from '@app/forms/number-input/number-input.component';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { CheckboxInputComponent } from '@app/forms/checkbox-input/checkbox-input.component';
import { PageLinkPickerButtonComponent } from '@app/ui/page-link-picker-button/page-link-picker-button.component';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { MediaLibraryComponent } from '@app/media-library/media-library.component';
import { ModalService } from '@app/services/modal.service';
import { AuthService } from '@app/services/auth.service';

const emptySlide = (title: string): HeroSlide => ({Title: title, Subtitle: '', Text: '', CtoText: '', CtoLink: '', SecondaryCtoText: '', SecondaryCtoLink: ''});

@Component({
  selector: 'app-section-editor-hero',
  imports: [
    ImagePickerSingleComponent,
    TextInputComponent,
    NumberInputComponent,
    CheckboxInputComponent,
    PageLinkPickerButtonComponent,
    BtIconComponent,
  ],
  templateUrl: './section-editor-hero.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './section-editor-hero.component.scss',
})
export class SectionEditorHeroComponent {
  section = input.required<SectionHero>();

  private modalService = inject(ModalService);
  private changeDetector = inject(ChangeDetectorRef);
  readonly locked = inject(AuthService).isReadonly;

  slideOf(image: CmsImage): HeroSlide | undefined {
    return this.section().Content.Slides?.[image.ID];
  }

  titleOf(image: CmsImage): string {
    return this.slideOf(image)?.Title ?? this.section().Content.Text ?? '';
  }

  /** Slide texts are only stored once something is entered, so opening the editor changes nothing. */
  setSlideField(image: CmsImage, field: keyof HeroSlide, value: string | undefined) {
    const content = this.section().Content;
    const slide = content.Slides?.[image.ID];
    const current = field === 'Title' ? this.titleOf(image) : '';
    if (!slide && (value ?? '') === current) return;
    content.Slides ??= {};
    (content.Slides[image.ID] ??= emptySlide(content.Text ?? ''))[field] = value ?? '';
  }

  async addImages() {
    const images = await this.modalService.openFinishable(MediaLibraryComponent, {
      isPicker: true,
      pickMultiple: true,
      preselectedAnimals: MediaLibraryComponent.contextAnimals(),
    }, 'modal-fullscreen');
    if (!images) return;
    const content = this.section().Content;
    content.MediaFiles = [...content.MediaFiles, ...images];
    this.changeDetector.markForCheck();
  }

  replaceImage(index: number, image: CmsImage | undefined) {
    const content = this.section().Content;
    const old = content.MediaFiles[index];
    if (!image || image.ID === old.ID) return;
    const slide = content.Slides?.[old.ID];
    content.MediaFiles = content.MediaFiles.map((img, i) => i === index ? image : img);
    if (slide) {
      this.removeUnusedSlide(old);
      content.Slides![image.ID] = slide;
    }
  }

  removeImage(index: number) {
    const content = this.section().Content;
    const removed = content.MediaFiles[index];
    content.MediaFiles = content.MediaFiles.filter((_, i) => i !== index);
    this.removeUnusedSlide(removed);
  }

  moveImage(index: number, offset: -1 | 1) {
    const images = [...this.section().Content.MediaFiles];
    const target = index + offset;
    if (target < 0 || target >= images.length) return;
    [images[index], images[target]] = [images[target], images[index]];
    this.section().Content.MediaFiles = images;
  }

  private removeUnusedSlide(image: CmsImage) {
    const content = this.section().Content;
    if (content.Slides && !content.MediaFiles.some(img => img.ID === image.ID)) {
      delete content.Slides[image.ID];
    }
  }
}
