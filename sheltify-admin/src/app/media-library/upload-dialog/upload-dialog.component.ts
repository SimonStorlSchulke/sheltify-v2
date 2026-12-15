import { ChangeDetectionStrategy, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AnimalService } from '@app/services/animal.service';
import { FinishableDialog } from '@app/services/modal.service';
import { TagsService } from '@app/services/tags.service';
import { TagComponent } from '@app/ui/tag/tag.component';
import { NgOptionComponent, NgSelectComponent } from '@ng-select/ng-select';

export interface MediaAssignment {
  tagNames: string[];
  animalIds: string[];
}

/** Asks which tags and animals files get before they are uploaded to the media library */
@Component({
  selector: 'app-upload-dialog',
  imports: [FormsModule, NgSelectComponent, NgOptionComponent, TagComponent],
  templateUrl: './upload-dialog.component.html',
  styleUrl: './upload-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class UploadDialogComponent extends FinishableDialog<MediaAssignment> implements OnInit, OnDestroy {
  readonly tagsService = inject(TagsService);
  readonly animalService = inject(AnimalService);

  files: File[] = [];
  selectedTagIds: string[] = [];
  selectedAnimalIds: string[] = [];

  previews: { name: string, url: string }[] = [];
  title = '';

  ngOnInit() {
    this.previews = this.files
      .filter(file => file.type.startsWith('image/'))
      .map(file => ({ name: file.name, url: URL.createObjectURL(file) }));

    const onlyImages = this.previews.length === this.files.length;
    const count = this.files.length;
    const noun = onlyImages ? (count === 1 ? 'Bild' : 'Bilder') : (count === 1 ? 'Datei' : 'Dateien');
    this.title = `${count} ${noun} hochladen`;
  }

  upload() {
    const tags = this.tagsService.availableTags();
    this.finishWith({
      tagNames: tags.filter(tag => this.selectedTagIds.includes(tag.ID)).map(tag => tag.Name),
      animalIds: [...this.selectedAnimalIds],
    });
  }

  override ngOnDestroy() {
    this.previews.forEach(preview => URL.revokeObjectURL(preview.url));
    super.ngOnDestroy();
  }
}
