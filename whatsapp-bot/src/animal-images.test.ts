import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CmsArticle } from '../../sheltify-lib/article-types.ts';
import type { CmsAnimal, CmsImage } from '../../sheltify-lib/cms-types.ts';
import { AnimalImages } from './animal-images.ts';
import type { SheltifyClient } from './sheltify-client.ts';

test('images with different headings end up in separate sections, also in a new article', async () => {
  let animal = { ID: 'a', Name: 'Bello' } as CmsAnimal;
  let article: CmsArticle | undefined;
  let queue = Promise.resolve();
  const errors: unknown[] = [];
  const animalImages = new AnimalImages<string>({
    sheltify: {
      getAnimals: async () => [animal],
      getArticle: async () => article,
      saveArticle: async (saved: CmsArticle) => (article = { ...saved, ID: 'article' }),
      saveAnimal: async (saved: CmsAnimal) => (animal = saved),
    } as unknown as SheltifyClient,
    sectionDelayMs: 60_000,
    enqueue: task => { queue = queue.then(task); },
    log: () => {},
    onSectionResult: async ({ error }) => { errors.push(error); },
  });

  const add = (id: string, heading?: string) => animalImages.addUploadedImage(animal, { ID: id } as CmsImage, id, heading);
  add('w1', 'Winter');
  add('s1', 'Sommer');
  add('w2', 'Winter');
  animalImages.flushAll();
  await queue;

  assert.deepEqual(errors, [undefined, undefined]);
  assert.deepEqual(article!.Structure.Rows.map(row => {
    switch (row.SectionType) {
      case 'title': return `${row.Content.Type}:${row.Content.Text}`;
      case 'image': return row.Content.MediaFiles.map(image => image.ID).join();
      default: return row.SectionType;
    }
  }), ['animal-chapter', 'h2:Sommer', 's1', 'h2:Winter', 'w1,w2']);
});
