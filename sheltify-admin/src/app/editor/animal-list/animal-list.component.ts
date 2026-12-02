import { ChangeDetectionStrategy, Component, computed, inject, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ActivatedRouteSnapshot, ResolveFn, Router } from '@angular/router';
import { createNewAnimal } from '@app/cms-types/cms-type.factory';
import { RadioButtonsInputComponent } from '@app/forms/radio-buttons-input/radio-buttons-input.component';
import { TextInputModalComponent } from '@app/forms/text-input-modal/text-input-modal.component';
import { LeftSidebarLayoutComponent } from '@app/layout/left-sidebar-layout/left-sidebar-layout.component';
import { AnimalService, validateAnimalName } from '@app/services/animal.service';
import { ModalService } from '@app/services/modal.service';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { AnimalFilter, AnimalFilterComponent, defaultAnimalFilter, matchesAnimalFilter } from '../animal-filter/animal-filter.component';
import { CmsImageDirective } from '@app/ui/cms-image.directive';
import { firstValueFrom } from 'rxjs';
import { CmsAnimal } from 'sheltify-lib/cms-types';
import { AnimalEditorComponent } from '../../editor/animal-editor/animal-editor.component';
import { CmsRequestService } from '../../services/cms-request.service';
import { AuthService } from '@app/services/auth.service';

export const animalResolver: ResolveFn<CmsAnimal> = (route: ActivatedRouteSnapshot) => {
  const id = route.paramMap.get('id')!;
  return inject(CmsRequestService).getAnimal(id);
}


@Component({
  selector: 'app-animal-list',
  imports: [
    AnimalEditorComponent,
    CmsImageDirective,
    BtIconComponent,
    LeftSidebarLayoutComponent,
    RadioButtonsInputComponent,
    AnimalFilterComponent,
  ],
  templateUrl: './animal-list.component.html',
  styleUrl: './animal-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnimalListComponent {
  readonly isReadonly = inject(AuthService).isReadonly;
  animalService = inject(AnimalService);
  private cmsRequestService = inject(CmsRequestService);
  private modalService = inject(ModalService);
  private tenantConfigurationService = inject(TenantConfigurationService);
  private router = inject(Router);
  private activatedRoute = inject(ActivatedRoute);

  editedAnimals = signal(new Map<string, CmsAnimal>([]));
  selectedAnimal = signal<CmsAnimal | null>(null);

  animalsWithSameArticle = computed(() => {
    return this.animalService.animalsByArticleID()[this.selectedAnimal()?.ArticleID ?? ''] ?? []
  });

  pageUrl = computed(() => {
    let url = this.tenantConfigurationService.config()?.SiteUrl;
    if (!url) return undefined;

    if (!url.endsWith('/')) url += '/';

    const animals = this.animalsWithSameArticle();
    animals.sort((a, b) => a.ID.localeCompare(b.ID));

    if (!animals[0]?.AnimalKind) return undefined;

    return url + 'tierartikel/' + animals.map(animal => animal.Name).join('-');
  })

  search = signal('');
  filter = signal<AnimalFilter>(defaultAnimalFilter);

  animalKinds = signal<string[]>(['alle']);
  selectedAnimalKind = model<string>('alle');

  constructor() {
    this.tenantConfigurationService.animalKinds().then(animalKinds => this.animalKinds.set(['alle', ...animalKinds]));
    this.activatedRoute.data.pipe(takeUntilDestroyed()).subscribe(({animal}) => this.selectedAnimal.set(animal));
    this.animalService.reloadAnimals();
  }

  animalList = computed(() => {
    return this.animalService.animals().filter(animal => {
      const matchesSearch = animal.Name?.toLowerCase().includes(this.search().toLowerCase());
      const matchesAnimalKind = this.selectedAnimalKind() == 'alle' || this.selectedAnimalKind() == animal.AnimalKind;
      return matchesSearch && matchesAnimalKind && matchesAnimalFilter(animal, this.filter());
    });
  })

  async toAnimal(id: string) {
    await this.router.navigate(['tiere', id]);
  }

  async newAnimal() {

    const name = (await this.modalService.openFinishable(TextInputModalComponent, {
      label: "Name eingeben",
      validate: validateAnimalName,
    }))?.trim();
    if (!name) return;

    const useDefaultAnimalKind = await this.tenantConfigurationService.useDefaultAnimalKind();

    const animal = createNewAnimal(name, useDefaultAnimalKind);

    const savedAnimal = await firstValueFrom(this.cmsRequestService.saveAnimal(animal));
    await this.animalService.reloadAnimals();
    this.selectedAnimal.set(savedAnimal);
    await this.toAnimal(savedAnimal.ID);
  }

  onSavedAnimal(animal: CmsAnimal | null) {
    if (animal) {
      //TODO wenn deployed: gucken ob das wirklich sinnvoll ist oder ob ein einfacher reload besser wäre.
      // structurecClone hier sinnvoll? Wenns fehlt wird liste bei jeder änderung geupdated, auch wenn nicht gespeichert wurde...
      this.editedAnimals.update(map => map.set(animal.ID!, structuredClone(animal)));
      this.animalService.reloadAnimals();
    }
  }

  onDeletedAnimal() {
    this.selectedAnimal.set(null);
    this.animalService.reloadAnimals();
  }
}
