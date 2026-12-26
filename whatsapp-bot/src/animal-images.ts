import type { Section } from '../../sheltify-lib/article-types.ts';
import type { CmsAnimal, CmsImage } from '../../sheltify-lib/cms-types.ts';
import { findAnimal, normalizeName } from './animal-matcher.ts';
import { insertImageRows, newAnimalChapter, newImageRows } from './article-placement.ts';
import type { SheltifyClient } from './sheltify-client.ts';

/** The animal a name in the group stands for: a known one, or a new one that is created with the first image. */
export type AnimalRef = ({ animal: CmsAnimal } | { newName: string }) & {
  /** Heading for the images sent with the name. */
  heading?: string,
};

export function animalRefName(ref: AnimalRef): string {
  return 'animal' in ref ? ref.animal.Name : ref.newName;
}

export const CREATED_BY_BOT_NOTE = 'Vom WhatsApp-Bot angelegt';

/** Result of adding the image section of an animal, with the sources the images came from. */
export type SectionResult<TSource> = {
  animalId: string,
  /** Undefined if the animal no longer exists. */
  animal?: CmsAnimal,
  heading?: string,
  sources: TSource[],
  /** The article was created for the section, because the animal had none. */
  articleCreated: boolean,
  error?: unknown,
};

type Batch<TSource> = {
  animalId: string,
  heading?: string,
  images: CmsImage[],
  sources: TSource[],
  timer?: ReturnType<typeof setTimeout>,
};

/**
 * Creates the animals named in the group and adds the uploaded images to their articles. The images of one animal
 * with the same heading that are uploaded shortly after each other end up in one image section. `TSource` is where an image came from,
 * passed back with the result.
 */
export class AnimalImages<TSource> {
  private readonly sheltify: SheltifyClient;
  private readonly sectionDelayMs: number;
  private readonly enqueue: (task: () => Promise<void>) => void;
  private readonly log: (text: string) => void;
  private readonly onSectionResult: (result: SectionResult<TSource>) => Promise<void>;
  /** By animal and heading. */
  private batches = new Map<string, Batch<TSource>>();

  constructor(options: {
    sheltify: SheltifyClient,
    /** How long after the last uploaded image of an animal its image section is added. */
    sectionDelayMs: number,
    /** Runs the task after all tasks enqueued before, so articles are not changed by two tasks at once. */
    enqueue: (task: () => Promise<void>) => void,
    log: (text: string) => void,
    /** Awaited before the next queued task, so a message about the result is sent before the bot stops. */
    onSectionResult: (result: SectionResult<TSource>) => Promise<void>,
  }) {
    this.sheltify = options.sheltify;
    this.sectionDelayMs = options.sectionDelayMs;
    this.enqueue = options.enqueue;
    this.log = options.log;
    this.onSectionResult = options.onSectionResult;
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

  addUploadedImage(animal: CmsAnimal, image: CmsImage, source: TSource, heading?: string) {
    const key = `${animal.ID}|${heading ?? ''}`;
    const batch: Batch<TSource> = this.batches.get(key) ?? { animalId: animal.ID!, heading, images: [], sources: [] };
    clearTimeout(batch.timer);
    batch.images.push(image);
    batch.sources.push(source);
    batch.timer = setTimeout(() => this.enqueue(() => this.addSection(key)), this.sectionDelayMs);
    this.batches.set(key, batch);
  }

  hasWaitingSections(): boolean {
    return this.batches.size > 0;
  }

  /** Adds the image sections of all animals now instead of waiting, used before the bot stops. */
  flushAll() {
    for (const [key, batch] of this.batches) {
      clearTimeout(batch.timer);
      this.enqueue(() => this.addSection(key));
    }
  }

  private async addSection(key: string) {
    const batch = this.batches.get(key);
    this.batches.delete(key);
    if (!batch || batch.images.length === 0) {
      return;
    }
    const { animalId, heading, sources } = batch;
    const rows = newImageRows(batch.images, heading);
    const result: SectionResult<TSource> = { animalId, heading, sources, articleCreated: false };
    try {
      result.animal = (await this.sheltify.getAnimals(true)).find(a => a.ID === animalId);
      if (!result.animal) {
        throw new Error('Tier existiert nicht mehr');
      }
      const article = result.animal.ArticleID ? await this.sheltify.getArticle(result.animal.ArticleID) : undefined;
      if (article) {
        insertImageRows(article, animalId, rows);
        await this.sheltify.saveArticle(article);
      } else {
        await this.createArticle(result.animal, rows);
        result.articleCreated = true;
      }
      this.log(`Bildersektion mit ${batch.images.length} Bild(ern) im Artikel von ${result.animal.Name} angelegt`);
    } catch (error) {
      result.error = error;
      this.log(`Bildersektion für Tier ${animalId} nicht angelegt, die Bilder sind aber hochgeladen: ${error}`);
    }
    await this.onSectionResult(result);
  }

  /** Like the admin: an article that starts with the chapter of the animal, linked to the animal. */
  private async createArticle(animal: CmsAnimal, imageRows: Section[]) {
    const article = await this.sheltify.saveArticle({
      Structure: { Rows: [newAnimalChapter(animal.ID!), ...imageRows] },
      ContentUpdateNote: '',
      InternalNote: '',
    });
    await this.sheltify.saveAnimal({ ...animal, ArticleID: article.ID });
  }
}
