import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findAnimal, isPossibleNewAnimalName, namesSeveralAnimals, normalizeName, splitHeading } from './animal-matcher.ts';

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

test('messages naming several animals are recognized', () => {
  assert.equal(namesSeveralAnimals('Bello und Luna', animals), true);
  assert.equal(namesSeveralAnimals('Max Moritz', animals), false);
  assert.equal(namesSeveralAnimals('Danke!', animals), false);
});

test('announcements are no new animal names', () => {
  for (const message of ['Neue Bilder', 'Fertig', 'So süß', 'Die Fotos von heute']) {
    assert.equal(isPossibleNewAnimalName(message), false, message);
  }
});

test('the text after a semicolon is the heading', () => {
  assert.deepEqual(splitHeading('Bello; im Winter 2026'), { nameText: 'Bello', heading: 'im Winter 2026' });
  assert.deepEqual(splitHeading('Bello;Drinnen;\n draußen '), { nameText: 'Bello', heading: 'Drinnen; draußen' });
  assert.deepEqual(splitHeading('Bello;'), { nameText: 'Bello', heading: undefined });
  assert.deepEqual(splitHeading('Bello'), { nameText: 'Bello' });
});
