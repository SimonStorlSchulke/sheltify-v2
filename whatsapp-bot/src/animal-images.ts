import type { CmsAnimal, CmsImage } from '../../sheltify-lib/cms-types.ts';
import { findAnimal, normalizeName } from './animal-matcher.ts';
import { insertImageSection, newAnimalChapter, newImageSection } from './article-placement.ts';
import type { SheltifyClient } from './sheltify-client.ts';

/** The animal a name in the group stands for: a known one, or a new one that is created with the first image. */
export type AnimalRef = { animal: CmsAnimal } | { newName: string };

export function animalRefName(ref: AnimalRef): string {
  return 'animal' in ref ? ref.animal.Name : ref.newName;
}

export const CREATED_BY_BOT_NOTE = 'Vom WhatsApp-Bot angelegt';

/**
 * Creates the animals named in the group and adds the uploaded images to their articles. The images of one animal
 * that are uploaded shortly after each other end up in one image section.
 */
export class AnimalImages {
  private readonly sheltify: SheltifyClient;
  private readonly sectionDelayMs: number;
  private readonly enqueue: (task: () => Promise<void>) => void;
  private readonly log: (text: string) => void;
  private batches = new Map<string, { images: CmsImage[], timer: ReturnType<typeof setTimeout> }>();

  constructor(options: {
    sheltify: SheltifyClient,
    /** How long after the last uploaded image of an animal its image section is added. */
    sectionDelayMs: number,
    /** Runs the task after all tasks enqueued before, so articles are not changed by two tasks at once. */
    enqueue: (task: () => Promise<void>) => void,
    log: (text: string) => void,
  }) {
    this.sheltify = options.sheltify;
    this.sectionDelayMs = options.sectionDelayMs;
    this.enqueue = options.enqueue;
    this.log = options.log;
  }

  /** The animal, created unpublished if it does not exist yet. `created` is true if it was created now. */
  async resolve(ref: AnimalRef): Promise<{ animal: CmsAnimal, created: boolean }> {
    if ('animal' in ref) {
      return { animal: ref.animal, created: false };
    }
    // an earlier image or someone in the admin may have created it in the meantime
    const existing = (await this.sheltify.getAnimals(true)).filter(a => normalizeName(a.Name) === normalizeName(ref.newName));
    const found = findAnimal(ref.newName, existing);
    if (found) {
      return { animal: found, created: false };
    }

    const animal = await this.sheltify.saveAnimal({
      Name: ref.newName.trim(),
      Status: 'tierheim',
      HomeFoundStatus: 'no',
      AnimalKind: await this.sheltify.defaultAnimalKind(),
      InternalNote: CREATED_BY_BOT_NOTE,
    });
    this.log(`Neues Tier ${animal.Name} angelegt (${animal.ID})`);
    return { animal, created: true };
  }

  addUploadedImage(animal: CmsAnimal, image: CmsImage) {
    const batch = this.batches.get(animal.ID!) ?? { images: [], timer: undefined as never };
    clearTimeout(batch.timer);
    batch.images.push(image);
    batch.timer = setTimeout(() => this.enqueue(() => this.addSection(animal.ID!)), this.sectionDelayMs);
    this.batches.set(animal.ID!, batch);
  }

  hasWaitingSections(): boolean {
    return this.batches.size > 0;
  }

  /** Adds the image sections of all animals now instead of waiting, used before the bot stops. */
  flushAll() {
    for (const [animalId, batch] of this.batches) {
      clearTimeout(batch.timer);
      this.enqueue(() => this.addSection(animalId));
    }
  }

  private async addSection(animalId: string) {
    const batch = this.batches.get(animalId);
    this.batches.delete(animalId);
    if (!batch || batch.images.length === 0) {
      return;
    }
    try {
      const animal = (await this.sheltify.getAnimals(true)).find(a => a.ID === animalId);
      if (!animal) {
        throw new Error('Tier existiert nicht mehr');
      }
      const article = animal.ArticleID ? await this.sheltify.getArticle(animal.ArticleID) : undefined;
      if (article) {
        insertImageSection(article, animalId, newImageSection(batch.images));
        await this.sheltify.saveArticle(article);
      } else {
        await this.createArticle(animal, batch.images);
      }
      this.log(`Bildersektion mit ${batch.images.length} Bild(ern) im Artikel von ${animal.Name} angelegt`);
    } catch (error) {
      this.log(`Bildersektion für Tier ${animalId} nicht angelegt, die Bilder sind aber hochgeladen: ${error}`);
    }
  }

  /** Like the admin: an article that starts with the chapter of the animal, linked to the animal. */
  private async createArticle(animal: CmsAnimal, images: CmsImage[]) {
    const article = await this.sheltify.saveArticle({
      Structure: { Rows: [newAnimalChapter(animal.ID!), newImageSection(images)] },
      ContentUpdateNote: '',
      InternalNote: '',
    });
    await this.sheltify.saveAnimal({ ...animal, ArticleID: article.ID });
  }
}
