import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CmsArticle, Section } from '../../sheltify-lib/article-types.ts';
import type { CmsImage } from '../../sheltify-lib/cms-types.ts';
import { isPossibleNewAnimalName } from './animal-matcher.ts';
import { insertImageSection, newAnimalChapter, newImageSection } from './article-placement.ts';

const text = (html: string): Section => ({ SectionType: 'text', BackgroundColor: '', Content: { Html: html } });
const images = (id: string): Section => newImageSection([{ ID: id } as CmsImage]);
const chapter = (animalId: string): Section => newAnimalChapter(animalId);
const columnsWithImage = (id: string): Section => ({
  SectionType: 'columns',
  BackgroundColor: '',
  Content: { FullWidth: false, Columns: [{ Grow: 1, Sections: [images(id)] }] },
});

/** Short labels of the rows: the text, the first image ID marked "new", or "chapter:<animal>". */
function insert(rows: Section[], animalId: string): string[] {
  const article = { Structure: { Rows: rows } } as CmsArticle;
  insertImageSection(article, animalId, images('new') as never);
  return article.Structure.Rows.map(row => {
    switch (row.SectionType) {
      case 'text': return row.Content.Html;
      case 'image': return `img:${row.Content.MediaFiles[0]!.ID}`;
      case 'animal-chapter': return `chapter:${row.Content.AnimalID}`;
      case 'columns': return 'columns';
      default: return row.SectionType;
    }
  });
}

test('single animal: above the topmost image section', () => {
  assert.deepEqual(
    insert([text('intro'), images('old1'), text('more'), images('old2'), chapter('a')], 'a'),
    ['intro', 'img:new', 'img:old1', 'more', 'img:old2', 'chapter:a'],
  );
});

test('single animal: image sections in columns count', () => {
  assert.deepEqual(insert([text('intro'), columnsWithImage('old')], 'a'), ['intro', 'img:new', 'columns']);
});

test('single animal without images: at the top, below a chapter heading at the very top', () => {
  assert.deepEqual(insert([text('intro')], 'a'), ['img:new', 'intro']);
  assert.deepEqual(insert([chapter('a'), text('intro')], 'a'), ['chapter:a', 'img:new', 'intro']);
  assert.deepEqual(insert([], 'a'), ['img:new']);
});

test('several animals: above the topmost image section of the own chapter', () => {
  const rows = () => [
    images('shared'), chapter('a'), text('a text'), images('a1'), chapter('b'), text('b text'), images('b1'), images('b2'),
  ];
  assert.deepEqual(insert(rows(), 'a'),
    ['img:shared', 'chapter:a', 'a text', 'img:new', 'img:a1', 'chapter:b', 'b text', 'img:b1', 'img:b2']);
  assert.deepEqual(insert(rows(), 'b'),
    ['img:shared', 'chapter:a', 'a text', 'img:a1', 'chapter:b', 'b text', 'img:new', 'img:b1', 'img:b2']);
});

test('several animals: directly below the chapter heading if the chapter has no images', () => {
  assert.deepEqual(
    insert([chapter('a'), images('a1'), chapter('b'), text('b text'), chapter('c')], 'b'),
    ['chapter:a', 'img:a1', 'chapter:b', 'img:new', 'b text', 'chapter:c'],
  );
});

test('several animals: a missing chapter is added at the end', () => {
  assert.deepEqual(
    insert([chapter('a'), images('a1'), chapter('b')], 'c'),
    ['chapter:a', 'img:a1', 'chapter:b', 'chapter:c', 'img:new'],
  );
});

test('short messages that look like names count as new animal names', () => {
  for (const name of ['Rex', 'Rex 2', 'Lady Di', 'Bärbel']) {
    assert.equal(isPossibleNewAnimalName(name), true, name);
  }
  for (const message of ['Danke!', 'Süß', 'ok 👍', 'Wer ist das?', '😍', 'x', 'Heute waren wir lange draußen', 'https://x.de', 'ja und nein']) {
    assert.equal(isPossibleNewAnimalName(message), false, message);
  }
});
