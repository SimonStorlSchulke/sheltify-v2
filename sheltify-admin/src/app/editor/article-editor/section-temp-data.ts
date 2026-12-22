import { firstValueFrom } from 'rxjs';
import { Section } from 'sheltify-lib/article-types';
import { animalsByArticleId, isAnimalHomeFoundBetween } from 'sheltify-lib/animal-util';
import { animalListDynamicAnimals, animalsWithPatrons, filterPublished, sortByPriorityAndPublishedAt } from 'sheltify-lib/cms-utils';
import { CmsRequestService } from '@app/services/cms-request.service';

/**
 * Loads the data that dynamic sections (animal lists, animal updates, ...) show in their preview
 * into their `Temp*` fields. It is not saved with the article - the website loads it itself.
 * @returns whether the section has dynamic data (and the preview should be re-rendered)
 */
export async function loadSectionTempData(section: Section, cmsRequestService: CmsRequestService): Promise<boolean> {
  switch (section.SectionType) {
    case 'animal-list':
      section.TempFoundAnimals = await firstValueFrom(cmsRequestService.getFilteredAnimals(section.Content));
      return true;
    case 'animal-list-dynamic': {
      const animals = (await firstValueFrom(cmsRequestService.getAnimals())).results ?? [];
      section.TempAnimals = animalListDynamicAnimals(section.Content, animals);
      return true;
    }
    case 'animal-updates':
      section.TempAnimalsByArticle = animalsByArticleId(await firstValueFrom(cmsRequestService.getAnimalUpdates(section.Content.days, section.Content.MaxEntries)));
      return true;
    case 'animal-patrons':
      section.TempAnimals = animalsWithPatrons((await firstValueFrom(cmsRequestService.getAnimals())).results ?? []);
      return true;
    case 'home-found': {
      const animals = (await firstValueFrom(cmsRequestService.getAnimals())).results ?? [];
      section.TempData = animals.filter(animal => isAnimalHomeFoundBetween(animal, section.Content.From, section.Content.To));
      return true;
    }
    case 'home-found-feedback':
      section.TempData = await firstValueFrom(cmsRequestService.getHomeFoundEntries());
      return true;
    case 'blogs':
      section.TempBlogs = sortByPriorityAndPublishedAt(filterPublished(await firstValueFrom(cmsRequestService.getPaginatedBlogEntries(300, 1, ''))));
      return true;
    case 'animal-chapter': {
      const animals = (await firstValueFrom(cmsRequestService.getAnimals())).results ?? [];
      section.TempAnimalName = animals.find(animal => animal.ID === section.Content.AnimalID)?.Name ?? null;
      return true;
    }
    case 'columns': {
      const loaded = await Promise.all(section.Content.Columns
        .flatMap(column => column.Sections)
        .map(columnSection => loadSectionTempData(columnSection, cmsRequestService)));
      return loaded.includes(true);
    }
    default:
      return false;
  }
}
