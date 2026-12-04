import { computed, Service, signal, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CmsAnimal, SqlNullTimeNow, SqlNullTimeNull } from 'sheltify-lib/cms-types';
import { CmsRequestService } from '@app/services/cms-request.service';

/** Same limits as the backend's animal validation. */
export function validateAnimalName(name: string): string | undefined {
  const length = name.trim().length;
  if (length === 0) return 'Bitte einen Namen eingeben';
  if (length < 2) return 'Der Name muss mindestens 2 Zeichen lang sein';
  if (length > 32) return 'Der Name darf höchstens 32 Zeichen lang sein';
  return undefined;
}

@Service()
export class AnimalService {
  private cmsRequestService = inject(CmsRequestService);

  constructor() {
    this.reloadAnimals();
  }

  animals = signal<CmsAnimal[]>([]);

  animalsByArticleID = computed(() => {
    return this.animals().reduce((acc, animal) => {
      const key = animal.ArticleID ?? 'NoArticle';
      acc[key] = acc[key] ?? [];
      acc[key].push(animal);
      return acc;
    }, {} as Record<string, CmsAnimal[]>);
  })

  async reloadAnimals() {
    const animals = await firstValueFrom(this.cmsRequestService.getAnimals());
    this.animals.set(animals.results ?? []);
  }

  async togglePublished(animalToSave: CmsAnimal) {
    if(animalToSave.PublishedAt?.Valid) {
      animalToSave.PublishedAt = SqlNullTimeNull();
      return await this.save(animalToSave);
    } else {
      animalToSave.PublishedAt = SqlNullTimeNow();
      try {
        return await this.save(animalToSave);
      } catch {
        animalToSave.PublishedAt = SqlNullTimeNull();
        return animalToSave;
      }
    }
  }

  isPublished(animal: CmsAnimal): boolean {
    return !!animal.PublishedAt?.Valid && !!animal.ArticleID;
  }

  /** Activating a status deactivates the other stati of its group (see TenantConfigurationService.animalStatusGroups). */
  setStatus(animal: CmsAnimal, status: string, active: boolean, animalStatusGroups: string[][]) {
    const animalStati = animalStatusGroups.flat();
    let currentStati = animal.Status?.split(',') ?? []
    currentStati = currentStati.filter(status => animalStati.includes(status));
    const stati = new Set(currentStati);
    if (active) {
      animalStatusGroups.find(group => group.includes(status))?.forEach(other => stati.delete(other));
      stati.add(status);
    } else {
      stati.delete(status);
    }
    animal.Status = [...stati].join(',');
  }

  /** Sets the active status of an exclusive group. undefined deactivates the whole group. */
  setExclusiveStatus(animal: CmsAnimal, group: string[], status: string | undefined, animalStatusGroups: string[][]) {
    if (status) {
      this.setStatus(animal, status, true, animalStatusGroups);
    } else {
      group.forEach(other => this.setStatus(animal, other, false, animalStatusGroups));
    }
  }

  activeStatusIn(animal: CmsAnimal, group: string[]): string | undefined {
    const stati = animal.Status?.split(',') ?? [];
    return group.find(status => stati.includes(status));
  }

  async save(animal: CmsAnimal, updateModificationDate = true) {
    if (!animal) {
      console.log("animal is null or undefined");
      return;
    }

    const savedAnimal = await firstValueFrom(this.cmsRequestService.saveAnimal(animal!, updateModificationDate));
    console.log("saved animal", savedAnimal);
    return savedAnimal;
  }
}
