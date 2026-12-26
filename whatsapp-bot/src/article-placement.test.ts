import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CmsArticle, Section } from '../../sheltify-lib/article-types.ts';
import type { CmsImage } from '../../sheltify-lib/cms-types.ts';
import { isPossibleNewAnimalName } from './animal-matcher.ts';
import { insertImageRows, newAnimalChapter, newImageRows, newImageSection } from './article-placement.ts';

const text = (html: string): Section => ({ SectionType: 'text', BackgroundColor: '', Content: { Html: html } });
const images = (id: string): Section => newImageSection([{ ID: id } as CmsImage]);
const title = (text: string, type: 'h1' | 'h2'): Section => ({
  SectionType: 'title', BackgroundColor: '', Content: { Text: text, Type: type, Anchor: '', Centered: false },
});
const chapter = (animalId: string): Section => newAnimalChapter(animalId);
const columnsWithImage = (id: string): Section => ({
  SectionType: 'columns',
  BackgroundColor: '',
  Content: { FullWidth: false, Columns: [{ Grow: 1, Sections: [images(id)] }] },
});

/** Short labels of the rows: the text, the first image ID marked "new", or "chapter:<animal>". */
function insert(rows: Section[], animalId: string, heading?: string): string[] {
  const article = { Structure: { Rows: rows } } as CmsArticle;
  insertImageRows(article, animalId, newImageRows([{ ID: 'new' } as CmsImage], heading));
  return article.Structure.Rows.map(row => {
    switch (row.SectionType) {
      case 'text': return row.Content.Html;
      case 'image': return `img:${row.Content.MediaFiles[0]!.ID}`;
      case 'animal-chapter': return `chapter:${row.Content.AnimalID}`;
      case 'title': return `${row.Content.Type}:${row.Content.Text}`;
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

test('the heading is an h2 directly above the new images', () => {
  assert.deepEqual(insert([text('intro'), images('old')], 'a', 'Winter'), ['intro', 'h2:Winter', 'img:new', 'img:old']);
  assert.deepEqual(insert([chapter('a')], 'a', 'Winter'), ['chapter:a', 'h2:Winter', 'img:new']);
  assert.deepEqual(insert([chapter('a'), chapter('b')], 'c', 'Winter'),
    ['chapter:a', 'chapter:b', 'chapter:c', 'h2:Winter', 'img:new']);
});

test('new images do not separate an h2 from its images', () => {
  const rows = () => [chapter('a'), title('Winter', 'h2'), images('old')];
  assert.deepEqual(insert(rows(), 'a', 'Sommer'), ['chapter:a', 'h2:Sommer', 'img:new', 'h2:Winter', 'img:old']);
  assert.deepEqual(insert(rows(), 'a'), ['chapter:a', 'img:new', 'h2:Winter', 'img:old']);
  assert.deepEqual(insert([...rows(), chapter('b')], 'a'), ['chapter:a', 'img:new', 'h2:Winter', 'img:old', 'chapter:b']);
  assert.deepEqual(insert([title('Bello', 'h1'), images('old')], 'a'), ['h1:Bello', 'img:new', 'img:old']);
});

test('short messages that look like names count as new animal names', () => {
  for (const name of ['Rex', 'Rex 2', 'Lady Di', 'Bärbel']) {
    assert.equal(isPossibleNewAnimalName(name), true, name);
  }
  for (const message of ['Danke!', 'Süß', 'ok 👍', 'Wer ist das?', '😍', 'x', 'Heute waren wir lange draußen', 'https://x.de', 'ja und nein']) {
    assert.equal(isPossibleNewAnimalName(message), false, message);
  }
});
