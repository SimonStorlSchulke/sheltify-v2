import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findAnimal, normalizeName } from './animal-matcher.ts';
import { ImageAssigner } from './image-assigner.ts';

const s = 1000;

function setup(graceMs = 60 * s, maxWaitMs = 600 * s) {
  let now = 0;
  const assigned: string[] = [];
  const waiting: string[] = [];
  const expired: string[] = [];
  const assigner = new ImageAssigner<string, string>({
    graceMs,
    maxWaitMs,
    now: () => now,
    onAssigned: ({ image, animal }) => assigned.push(`${image}:${animal}`),
    onWaitingForName: image => waiting.push(image),
    onExpired: image => expired.push(image),
  });
  const at = (time: number) => { now = time; assigner.tick(); };
  return { assigner, assigned, waiting, expired, at };
}

test('images after a name belong to it once the grace period ended', () => {
  const { assigner, assigned, at } = setup();
  assigner.addName('a', 'Bello', 0);
  assigner.addImage('a', 'img1', 5 * s);
  assigner.addImage('a', 'img2', 5 * s);
  at(30 * s);
  assert.deepEqual(assigned, []);
  at(66 * s);
  assert.deepEqual(assigned, ['img1:Bello', 'img2:Bello']);
});

test('images before a name belong to it right away', () => {
  const { assigner, assigned, at } = setup();
  at(0);
  assigner.addImage('a', 'img1', 0);
  assigner.addName('a', 'Bello', 20 * s);
  assert.deepEqual(assigned, ['img1:Bello']);
});

test('images belong to the closer name when one follows within the grace period', () => {
  const { assigner, assigned, at } = setup();
  assigner.addName('a', 'Bello', 0);
  assigner.addImage('a', 'img1', 5 * s);
  assigner.addImage('a', 'img2', 100 * s);
  at(100 * s);
  assert.deepEqual(assigned, ['img1:Bello']);
  assigner.addName('a', 'Luna', 110 * s);
  assert.deepEqual(assigned, ['img1:Bello', 'img2:Luna']);
});

test('alternating images and names, name after images', () => {
  const { assigner, assigned, at } = setup();
  at(0);
  assigner.addImage('a', 'img1', 0);
  assigner.addName('a', 'Bello', 10 * s);
  assigner.addImage('a', 'img2', 40 * s);
  assigner.addName('a', 'Luna', 45 * s);
  assert.deepEqual(assigned, ['img1:Bello', 'img2:Luna']);
});

test('senders are handled separately', () => {
  const { assigner, assigned, at } = setup();
  at(0);
  assigner.addImage('a', 'img1', 0);
  assigner.addName('b', 'Luna', 5 * s);
  assigner.addName('a', 'Bello', 10 * s);
  assert.deepEqual(assigned, ['img1:Bello']);
});

test('a caption assigns its image and other images of the album', () => {
  const { assigner, assigned } = setup();
  assigner.addImage('a', 'img2', 0);
  assigner.addImageWithName('a', 'img1', 'Bello', 0);
  assert.deepEqual(assigned, ['img1:Bello', 'img2:Bello']);
});

test('images without name wait, get the next name, or expire', () => {
  const { assigner, assigned, waiting, expired, at } = setup(60 * s, 600 * s);
  at(0);
  assigner.addImage('a', 'img1', 0);
  assigner.addImage('b', 'img2', 0);
  at(61 * s);
  assert.deepEqual(waiting, ['img1', 'img2']);
  assigner.addName('a', 'Bello', 200 * s);
  assert.deepEqual(assigned, ['img1:Bello']);
  at(601 * s);
  assert.deepEqual(expired, ['img2']);
});

test('an old name is not used for later images', () => {
  const { assigner, assigned, waiting, at } = setup(60 * s, 600 * s);
  assigner.addName('a', 'Bello', 0);
  at(700 * s);
  assigner.addImage('a', 'img1', 700 * s);
  at(761 * s);
  assert.deepEqual(assigned, []);
  assert.deepEqual(waiting, ['img1']);
});

const animals = [
  { ID: '1', Name: 'Bello', HomeFoundStatus: 'no' as const },
  { ID: '2', Name: 'Bällchen', HomeFoundStatus: 'no' as const },
  { ID: '3', Name: 'Max', HomeFoundStatus: 'yes' as const },
  { ID: '4', Name: 'Max', HomeFoundStatus: 'no' as const },
  { ID: '5', Name: 'Max Moritz', HomeFoundStatus: 'no' as const },
  { ID: '6', Name: 'Luna', HomeFoundStatus: 'no' as const },
];

test('names are found regardless of case, umlauts and punctuation', () => {
  assert.equal(normalizeName(' Bällchen! '), 'baellchen');
  assert.equal(findAnimal('bello', animals)?.ID, '1');
  assert.equal(findAnimal('Baellchen', animals)?.ID, '2');
  assert.equal(findAnimal('BÄLLCHEN 🐶', animals)?.ID, '2');
});

test('names within a message are found if they are unambiguous', () => {
  assert.equal(findAnimal('Bello beim Spaziergang', animals)?.ID, '1');
  assert.equal(findAnimal('Max Moritz heute', animals)?.ID, '5');
  assert.equal(findAnimal('Bello und Luna', animals), undefined);
  assert.equal(findAnimal('Danke!', animals), undefined);
  assert.equal(findAnimal('Belloo', animals), undefined);
});

test('of several animals with the same name the one not adopted wins', () => {
  assert.equal(findAnimal('Max', animals)?.ID, '4');
});
