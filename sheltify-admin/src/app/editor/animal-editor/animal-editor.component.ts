import { Component, input, inject, output, ChangeDetectionStrategy, OnInit, effect, DestroyRef, computed, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Log } from '@app/services/log';
import { firstValueFrom, lastValueFrom, Subject } from 'rxjs';
import { CmsArticle } from 'sheltify-lib/article-types';
import { createEmptyArticle } from '@app/cms-types/cms-type.factory';
import { newAnimalChapterSection } from '@app/editor/article-editor/article-section.factory';
import { CmsAnimal, SqlNullTimeNow, SqlNullTimeNull } from 'sheltify-lib/cms-types';
import { SaveAnimalComponent } from '@app/editor/animal-editor/save-animal/save-animal.component';
import { ArticleEditorComponent, ArticleSaveOptions } from '@app/editor/article-editor/article-editor.component';
import { CheckboxInputComponent } from '@app/forms/checkbox-input/checkbox-input.component';
import { DatePickerComponent } from '@app/forms/date-picker/date-picker.component';
import { ImagePickerSingleComponent } from '@app/forms/image-picker-single/image-picker-single.component';
import { NumberInputComponent } from '@app/forms/number-input/number-input.component';
import { RadioButtonsInputComponent } from '@app/forms/radio-buttons-input/radio-buttons-input.component';
import { SelectInputComponent } from '@app/forms/select-input/select-input.component';
import { AlertService } from '@app/services/alert.service';
import { AnimalService } from '@app/services/animal.service';
import { AskSaveService } from '@app/services/ask-save.service';
import { ModalService } from '@app/services/modal.service';
import { MediaLibraryComponent } from '@app/media-library/media-library.component';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { AnimalPickerDialogComponent } from '@app/ui/animal-picker-dialog/animal-picker-dialog.component';
import { LastEditedComponent } from '@app/ui/last-edited/last-edited.component';
import { ManageEntryButtonsComponent } from '@app/ui/manage-entry-buttons/manage-entry-buttons.component';
import { TextInputComponent } from '../../forms/text-input/text-input.component';
import { CmsRequestService } from '../../services/cms-request.service';
import { AuthService } from '@app/services/auth.service';
import { TEXT_EDITOR_HEADING_LEVELS } from '@app/editor/text-editor/text-editor.component';

@Component({
  selector: 'app-animal-editor',
  imports: [
    TextInputComponent,
    FormsModule,
    CheckboxInputComponent,
    ImagePickerSingleComponent,
    ArticleEditorComponent,
    DatePickerComponent,
    RadioButtonsInputComponent,
    NumberInputComponent,
    SelectInputComponent,
    LastEditedComponent,
    ManageEntryButtonsComponent,
  ],
  templateUrl: './animal-editor.component.html',
  styleUrl: './animal-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The animal's name is the article's H1.
  providers: [{ provide: TEXT_EDITOR_HEADING_LEVELS, useValue: [2, 3] }],
})
export class AnimalEditorComponent implements OnInit {
  private authService = inject(AuthService);
  readonly isReadonly = this.authService.isReadonly;
  readonly isSuperAdmin = this.authService.isSuperAdmin;
  tenantConfigurationService = inject(TenantConfigurationService);
  private cmsRequestService = inject(CmsRequestService);
  private modalService = inject(ModalService);
  private animalService = inject(AnimalService);
  private alertService = inject(AlertService);
  private askSaveService = inject(AskSaveService);



  animal = input<CmsAnimal | null>(null);
  animals = input.required<CmsAnimal[] | null>();
  saved = output<CmsAnimal | null>();
  deleted = output();

  saveArticle$ = new Subject<ArticleSaveOptions>();
  private articleEditor = viewChild(ArticleEditorComponent);
  animalStatusGroups: string[][] = [];
  animalKinds: string[] = [];


  constructor() {
    this.askSaveService.registerSaveHandler(() => this.saveFromUI(), inject(DestroyRef));

    // The media library opened from here (portrait, image sections in the article) starts
    // filtered to the images of this animal - or of all animals sharing its article.
    effect(() => {
      const animal = this.animal();
      const animalsInArticle = animal?.ArticleID ? this.animalService.animalsByArticleID()[animal.ArticleID] : undefined;
      MediaLibraryComponent.contextAnimals.set(animal ? (animalsInArticle?.length ? animalsInArticle : [animal]) : []);
    });
    inject(DestroyRef).onDestroy(() => MediaLibraryComponent.contextAnimals.set([]));
  }

  async ngOnInit() {
    this.animalKinds = (await this.tenantConfigurationService.animalKinds());
    this.animalStatusGroups = (await this.tenantConfigurationService.animalStatusGroups());
  }

  /** The animal and its article are captured up front - a navigation may swap them while the dialog is open. */
  async saveFromUI(): Promise<boolean> {
    const animal = this.animal();
    if (!animal) return false;
    const articleEditor = this.articleEditor();
    // update notes only appear in "Tierupdates" sections, which list unadopted animals with an article
    if (!animal.ArticleID || animal.HomeFoundStatus === 'yes') {
      return this.save(animal, articleEditor, false);
    }
    const saveOptions = await this.modalService.openFinishable(SaveAnimalComponent, {
      animalName: animal.Name,
      animals: [animal, ...this.otherAnimalsInArticle()],
    });
    if (!saveOptions) return false;
    return this.save(animal, articleEditor, saveOptions.pushUpdate, saveOptions.updateNote, saveOptions.updatedAnimalIds);
  }

  private async save(
    animal: CmsAnimal,
    articleEditor: ArticleEditorComponent | undefined,
    pushUpdate: boolean = true,
    updateNote: string = '',
    updatedAnimalIds: string[] = [],
  ): Promise<boolean> {
    try {
      const savedAnimal = await this.animalService.save(animal, pushUpdate);
      if (!savedAnimal) return false;
      await articleEditor?.save({updateNote, pushUpdate, updatedAnimalIds});
      articleEditor?.refreshAnimalChapters();
      this.saved.emit(savedAnimal);
      return true;
    } catch {
      return false;
    }
  }

  /** Mirrors the backend's publishing validation, so the button can't fail. */
  publishBlockedReason(animal: CmsAnimal): string | undefined {
    const missing: string[] = [];
    if (animal.HomeFoundStatus === 'yes') {
      if (!animal.HomeFoundAt?.Valid) missing.push('das Vermittlungsdatum');
    } else {
      if (!animal.ArticleID) missing.push('ein Artikel (unten "Artikel erstellen")');
      if (animal.Gender !== 'male' && animal.Gender !== 'female') missing.push('das Geschlecht');
      if (!animal.AnimalKind) missing.push('die Tierart');
    }
    return missing.length ? `Zum Publizieren fehlt ${missing.join(', ')}` : undefined;
  }

  async togglePublished() {
    const savedAnimal = await this.animalService.togglePublished(this.animal()!);

    if (savedAnimal) {
      this.saved.emit(savedAnimal!);
      this.saveArticle$.next({pushUpdate: false, updateNote: ''});
    }
  }

  async createArticle() {
    const article: CmsArticle = createEmptyArticle();
    article.Structure.Rows.push(newAnimalChapterSection(this.animal()!.ID));
    const savedArticle = await firstValueFrom(this.cmsRequestService.saveArticle(article));
    this.animal()!.ArticleID = savedArticle.ID;
    await this.save(this.animal()!, undefined);
  }

  /** Other animals sharing the article of this animal. Only those can be unlinked from the article. */
  otherAnimalsInArticle = computed(() => {
    const animal = this.animal();
    if (!animal?.ArticleID) return [];
    return (this.animalService.animalsByArticleID()[animal.ArticleID] ?? []).filter(a => a.ID !== animal.ID);
  });

  /** Like the website: only articles with several animals that are not home found show their animal chapters. */
  isGroupArticle(animal: CmsAnimal): boolean {
    return [animal, ...this.otherAnimalsInArticle()].filter(a => a.HomeFoundStatus !== 'yes').length > 1;
  }

  otherAnimalNamesInArticle = computed(() => this.otherAnimalsInArticle().map(a => a.Name).join(', '));

  async unlinkArticle() {
    const animal = this.animal();
    const others = this.otherAnimalsInArticle();
    if (!animal?.ArticleID || others.length === 0) return;

    const isPublished = !!animal.PublishedAt?.Valid;
    const answer = await this.alertService.openAlert(
      'Tier vom Artikel trennen?',
      `${animal.Name} wird vom Artikel getrennt, der Artikel bleibt für ${this.otherAnimalNamesInArticle()} bestehen.`,
      ['ja', 'nein'],
    );
    if (answer !== 'ja') return;

    // persist pending changes of the article before this editor loses it
    const articleEditor = this.articleEditor();
    articleEditor?.removeAnimalChapter(animal.ID);
    await articleEditor?.save({pushUpdate: false, updateNote: ''});

    const {ArticleID, Article, PublishedAt} = animal;
    animal.ArticleID = undefined;
    animal.Article = undefined;
    if (isPublished) animal.PublishedAt = SqlNullTimeNull();

    try {
      const savedAnimal = await this.animalService.save(animal);
      if (savedAnimal) this.saved.emit(savedAnimal);
    } catch {
      Object.assign(animal, {ArticleID, Article, PublishedAt});
    }
  }

  async assignExistingArticle() {
    const selectableAnimals = this.animals()?.filter(animal => (
      animal.ID !== this.animal()?.ID) && this.animalService.isPublished(animal)
    );
    const selectedAnimal = await this.modalService.openFinishable(AnimalPickerDialogComponent, {
      animals: selectableAnimals,
    });

    if (!selectedAnimal?.ArticleID) return;
    const animal = this.animal()!;
    const article = await firstValueFrom(this.cmsRequestService.getArticle(selectedAnimal.ArticleID));
    const hasChapter = article.Structure.Rows.some(section => section.SectionType === 'animal-chapter' && section.Content.AnimalID === animal.ID);
    if (!hasChapter) {
      article.Structure.Rows.push(newAnimalChapterSection(animal.ID));
      await firstValueFrom(this.cmsRequestService.saveArticle(article));
    }
    animal.ArticleID = selectedAnimal.ArticleID;
    await this.save(animal, undefined);
  }

  async delete() {
    if (!await this.alertService.confirmDelete(`Tier „${this.animal()!.Name}“`)) return;
    const articleEditor = this.articleEditor();
    if (articleEditor && this.otherAnimalsInArticle().length > 0) {
      articleEditor.removeAnimalChapter(this.animal()!.ID);
      await articleEditor.save({pushUpdate: false, updateNote: ''});
    }
    await lastValueFrom(this.cmsRequestService.deleteAnimals([this.animal()!.ID]));
    this.deleted.emit();
  }

  setStatus(status: string, active: boolean) {
    this.askSaveService.markDirty();
    const animal = this.animal()!;
    this.animalService.setStatus(animal, status, active, this.animalStatusGroups)
  }

  setExclusiveStatus(group: string[], status: string | undefined) {
    this.askSaveService.markDirty();
    this.animalService.setExclusiveStatus(this.animal()!, group, status, this.animalStatusGroups);
  }

  activeStatusIn(group: string[]): string | undefined {
    return this.animalService.activeStatusIn(this.animal()!, group);
  }

  /** The website shows no page for an article whose animals have all found a home. */
  allAnimalsInArticleHomeFound(animal: CmsAnimal): boolean {
    return animal.HomeFoundStatus === 'yes' && this.otherAnimalsInArticle().every(other => other.HomeFoundStatus === 'yes');
  }

  async setHomeFoundAt(homeFoundStatus: string | undefined) {
    const animal = this.animal();
    if(homeFoundStatus == 'yes' && animal) {
      animal.HomeFoundAt = SqlNullTimeNow();
      if (!Log.assertExists(this.animalService.animalsByArticleID()[animal.ArticleID ?? ''])) return;
      if (!this.allAnimalsInArticleHomeFound(animal)) return;

      const prefix = this.otherAnimalsInArticle().length > 0 ? 'Alle Tiere des Artikels wurden' : `${animal.Name} wurde`;
      await this.removeArticle(animal, 'Darf der Artikel gelöscht werden?', `${prefix} auf 'vermittelt' gestellt. `);
    }
  }

  async deleteArticle(animal: CmsAnimal) {
    const articleId = animal.ArticleID;
    if (!articleId) return;

    const others = this.otherAnimalNamesInArticle();
    const answer = await this.alertService.openAlert(
      'Artikel löschen?',
      `Der Artikel wird endgültig gelöscht${others ? `, auch für ${others}` : ''}. Die Steckbriefinformationen bleiben bestehen.`,
      ['löschen', 'abbrechen'],
    );
    if (answer !== 'löschen') return;

    await lastValueFrom(this.cmsRequestService.deleteArticles([articleId]));
    // the backend unlinks the article from all of its animals
    animal.ArticleID = undefined;
    animal.Article = undefined;
    await this.animalService.reloadAnimals();
  }

  async removeArticle(animal: CmsAnimal, title = 'Artikel entfernen?', intro = '') {
    const articleId = animal.ArticleID;
    if (!articleId) return;

    const answer = await this.alertService.openAlert(
      title,
      `${intro}Der Artikel wird nicht mehr auf der Webseite angezeigt und kann gelöscht werden, um Speicherplatz auf dem Server zu sparen. Die Steckbriefinformationen bleiben bestehen.`,
      ['ja', 'nein']
    );
    if (answer !== 'ja') return;

    await lastValueFrom(this.cmsRequestService.deleteArticles([articleId]));
    // the backend unlinks the article from all of its animals
    animal.ArticleID = undefined;
    animal.Article = undefined;
    await this.animalService.reloadAnimals();
  }
}
