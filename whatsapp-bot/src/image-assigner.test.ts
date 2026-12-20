import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ImageAssigner, type SentName } from './image-assigner.ts';

const knownAnimals = ['Bello', 'Luna', 'Max', 'Rocky', 'Nala'];

function name(text: string): SentName<string> {
  return { animal: text, id: text, known: knownAnimals.includes(text) };
}

const severalAnimals: SentName<string> = { animal: undefined, id: '', known: false };

function setup() {
  let now = 0;
  let nextId = 0;
  const assigned: Record<string, string> = {};
  const waiting: string[] = [];
  const unclear: string[] = [];
  const expired: string[] = [];
  const assigner = new ImageAssigner<string, string>({
    quietMs: 60_000,
    maxWaitMs: 600_000,
    now: () => now,
    onAssigned: ({ image, animal }) => {
      assert.equal(assigned[image], undefined, `${image} assigned twice`);
      assigned[image] = animal;
    },
    onWaitingForName: images => waiting.push(...images),
    onUnclear: images => unclear.push(...images),
    onExpired: images => expired.push(...images),
  });

  const wait = (seconds: number) => {
    for (let i = 0; i < seconds; i++) {
      now += 1000;
      assigner.tick();
    }
  };
  /** Sends messages two seconds apart: "#..." is an image, "~..." a text without name, everything else a name. */
  const send = (...messages: string[]) => {
    for (const message of messages) {
      const id = `m${nextId++}`;
      if (message.startsWith('#')) {
        assigner.addImage('a', message, message, now);
      } else if (message.startsWith('~')) {
        assigner.addText('a', id, now);
      } else {
        assigner.addName('a', id, name(message), now);
      }
      wait(2);
    }
  };
  return { assigner, assigned, waiting, unclear, expired, send, wait, now: () => now };
}

test('quick series with the names after the images', () => {
  const { assigned, unclear, send, wait } = setup();
  send('#b1', '#b2', 'Bello', '#l1', 'Luna', '#m1', '#m2', '#m3', 'Max');
  wait(10);
  assert.deepEqual(assigned, { '#b1': 'Bello', '#b2': 'Bello', '#l1': 'Luna', '#m1': 'Max', '#m2': 'Max', '#m3': 'Max' });
  assert.deepEqual(unclear, []);
});

test('quick series with the names before the images', () => {
  const { assigned, unclear, send, wait } = setup();
  send('Bello', '#b1', '#b2', 'Luna', '#l1', 'Max', '#m1', '#m2');
  wait(61);
  assert.deepEqual(assigned, { '#b1': 'Bello', '#b2': 'Bello', '#l1': 'Luna', '#m1': 'Max', '#m2': 'Max' });
  assert.deepEqual(unclear, []);
});

test('pauses within a series do not change the order', () => {
  const after = setup();
  after.send('#b1');
  after.wait(90);
  assert.deepEqual(after.waiting, ['#b1']);
  after.send('Bello', '#l1');
  after.wait(90);
  after.send('Luna');
  after.wait(10);
  assert.deepEqual(after.assigned, { '#b1': 'Bello', '#l1': 'Luna' });

  const before = setup();
  before.send('Bello', '#b1', 'Luna');
  before.wait(90);
  before.send('#l1');
  before.wait(61);
  assert.deepEqual(before.assigned, { '#b1': 'Bello', '#l1': 'Luna' });
});

test('images at the end without name are not given to the previous animal', () => {
  const { assigned, waiting, expired, send, wait } = setup();
  send('#b1', 'Bello', '#x1');
  wait(61);
  assert.deepEqual(assigned, { '#b1': 'Bello' });
  assert.deepEqual(waiting, ['#x1']);
  wait(600);
  assert.deepEqual(expired, ['#x1']);
});

test('album images that arrive after the name still belong to it', () => {
  const { assigner, assigned, send, wait, now } = setup();
  assigner.addAlbum('a', 'album1', now());
  assigner.addImage('a', '#b1', '#b1', now(), { albumId: 'album1' });
  send('Bello');
  assigner.addImage('a', '#b2', '#b2', now(), { albumId: 'album1' });
  wait(20);
  assigner.addAlbum('a', 'album2', now());
  send('Luna');
  wait(20);
  assigner.addImage('a', '#l1', '#l1', now(), { albumId: 'album2' });
  send('#m1', 'Max');
  wait(10);
  assert.deepEqual(assigned, { '#b1': 'Bello', '#b2': 'Bello', '#l1': 'Luna', '#m1': 'Max' });
});

test('a message that is decrypted later keeps its place', () => {
  const { assigner, assigned, send, wait, now } = setup();
  send('#b1');
  assigner.addMissing('a', 'late', now());
  send('#l1', 'Luna');
  wait(10);
  assert.deepEqual(assigned, {});
  assigner.addName('a', 'late', name('Bello'), now());
  wait(10);
  assert.deepEqual(assigned, { '#b1': 'Bello', '#l1': 'Luna' });
});

test('images before a message that stays unreadable are unclear', () => {
  const { assigner, assigned, unclear, send, wait, now } = setup();
  send('#b1');
  assigner.addMissing('a', 'lost', now());
  send('#l1', 'Luna');
  wait(65);
  assert.deepEqual(assigned, { '#l1': 'Luna' });
  assert.deepEqual(unclear, ['#b1']);
});

test('a corrected name and chat after a name do not create a new animal', () => {
  const { assigned, unclear, send, wait } = setup();
  send('#b1', 'Belo', 'Bello', '#l1', 'Luna', 'kam gestern an', '#m1', 'Max');
  wait(61);
  assert.deepEqual(assigned, { '#b1': 'Bello', '#l1': 'Luna', '#m1': 'Max' });
  assert.deepEqual(unclear, []);
});

test('a new animal is assigned when the sender continues or stops', () => {
  const { assigned, send, wait } = setup();
  send('#r1', 'Rex');
  wait(10);
  assert.deepEqual(assigned, {});
  wait(50);
  assert.deepEqual(assigned, { '#r1': 'Rex' });
  send('#f1', 'Frida', '#b1');
  wait(10);
  assert.deepEqual(assigned, { '#r1': 'Rex', '#f1': 'Frida' });
});

test('images after two names in a row are unclear until answered', () => {
  const { assigner, assigned, unclear, send, wait } = setup();
  send('#b1', 'Bello', 'Luna', '#x1', '#x2', 'Max', '#r1', 'Rocky');
  wait(61);
  assert.deepEqual(assigned, { '#b1': 'Bello', '#r1': 'Rocky' });
  assert.deepEqual(unclear, ['#x1', '#x2']);
  assert.equal(assigner.answer('#x1', 'Luna'), 'assigned');
  assert.deepEqual(assigned, { '#b1': 'Bello', '#r1': 'Rocky', '#x1': 'Luna', '#x2': 'Luna' });
  assert.equal(assigner.answer('#x1', 'Max'), 'already-assigned');
  assert.equal(assigner.answer('other', 'Max'), 'unknown');
});

test('a name sent after the question answers it', () => {
  const { assigned, send, wait } = setup();
  send('#b1', 'Bello', 'Luna', '#x1', 'Max');
  wait(61);
  send('Max', '#r1', 'Rocky');
  wait(10);
  assert.deepEqual(assigned, { '#b1': 'Bello', '#x1': 'Max', '#r1': 'Rocky' });
});

test('a message naming several animals or a text between images is no name for them', () => {
  const several = setup();
  several.send('#x1');
  several.assigner.addName('a', 'both', severalAnimals, several.now());
  several.send('#l1', 'Luna');
  several.wait(61);
  assert.deepEqual(several.assigned, { '#l1': 'Luna' });
  assert.deepEqual(several.unclear, ['#x1']);

  const text = setup();
  text.send('#x1', '~das ist unser kleiner Neuzugang Rex', '#l1', '~was für eine Süße', 'Luna');
  text.wait(61);
  assert.deepEqual(text.assigned, { '#l1': 'Luna' });
  assert.deepEqual(text.unclear, ['#x1']);
});

test('a series that fits both orders is not guessed', () => {
  const { assigned, unclear, send, wait } = setup();
  send('Bello', '#x1', 'Luna');
  wait(61);
  assert.deepEqual(assigned, {});
  assert.deepEqual(unclear, ['#x1']);
});

test('chat before a series that looks like a name does not shift the names', () => {
  const { assigned, unclear, send, wait } = setup();
  send('Waldspaziergang', '#b1', 'Bello', '#l1');
  wait(61);
  assert.deepEqual(assigned, {});
  assert.deepEqual(unclear, ['#b1', '#l1']);
});

test('images are unclear when the order changes within a series', () => {
  const { assigned, unclear, send, wait } = setup();
  send('Bello', '#b1');
  wait(61);
  send('#l1', 'Luna');
  wait(61);
  assert.deepEqual(assigned, { '#b1': 'Bello' });
  assert.deepEqual(unclear, ['#l1']);
});

test('captions count for their image and album only', () => {
  const { assigner, assigned, unclear, send, wait, now } = setup();
  send('#b1', 'Bello');
  assigner.addImage('a', '#l1', '#l1', now(), { albumId: 'album', caption: name('Luna') });
  assigner.addImage('a', '#l2', '#l2', now(), { albumId: 'album' });
  send('#m1', 'Max');
  assigner.addImage('a', '#r1', '#r1', now(), { albumId: 'mixed', caption: name('Rocky') });
  assigner.addImage('a', '#n1', '#n1', now(), { albumId: 'mixed', caption: name('Nala') });
  assigner.addImage('a', '#x1', '#x1', now(), { albumId: 'mixed' });
  send('#b2', 'Bello');
  wait(61);
  assert.deepEqual(assigned, {
    '#b1': 'Bello', '#l1': 'Luna', '#l2': 'Luna', '#m1': 'Max', '#r1': 'Rocky', '#n1': 'Nala', '#b2': 'Bello',
  });
  assert.deepEqual(unclear, ['#x1']);
});

test('without album information a caption counts for the images sent together with it', () => {
  const { assigner, assigned, send, wait, now } = setup();
  assigner.addImage('a', '#b1', '#b1', now(), { caption: name('Bello') });
  send('#b2', '#b3');
  wait(61);
  assert.deepEqual(assigned, { '#b1': 'Bello', '#b2': 'Bello', '#b3': 'Bello' });
});

test('senders are handled separately', () => {
  const { assigner, assigned, send, wait, now } = setup();
  send('#b1');
  assigner.addName('b', 'other', name('Luna'), now());
  send('Bello');
  wait(10);
  assert.deepEqual(assigned, { '#b1': 'Bello' });
});

test('a long pause starts a new series', () => {
  const { assigned, send, wait } = setup();
  send('#b1', 'Bello');
  wait(700);
  send('Luna', '#l1');
  wait(61);
  assert.deepEqual(assigned, { '#b1': 'Bello', '#l1': 'Luna' });
});

test('messages received at once after the bot was offline are split into series by their send time', () => {
  const { assigner, assigned, expired, wait } = setup();
  const hour = 3_600_000;
  assigner.addImage('a', '#x1', '#x1', -5 * hour);
  assigner.addImage('a', '#b1', '#b1', -2 * hour);
  assigner.addName('a', 'n1', name('Bello'), -2 * hour);
  assigner.addName('a', 'n2', name('Luna'), -hour);
  assigner.addImage('a', '#l1', '#l1', -hour);
  wait(601);
  assert.deepEqual(assigned, { '#b1': 'Bello', '#l1': 'Luna' });
  assert.deepEqual(expired, ['#x1']);
});

test('long series with random pauses and late album images are assigned correctly', () => {
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  for (let round = 0; round < 200; round++) {
    const { assigner, assigned, wait, now } = setup();
    const namesFirst = round % 2 === 0;
    const expected: Record<string, string> = {};
    let late: { due: number, add: () => void }[] = [];
    const pause = () => {
      const seconds = 1 + Math.floor(random() * 25);
      for (let i = 0; i < seconds; i++) {
        wait(1);
        late.filter(l => l.due <= now()).forEach(l => l.add());
        late = late.filter(l => l.due > now());
      }
    };

    for (let dog = 0; dog < 12; dog++) {
      const animal = knownAnimals[dog % knownAnimals.length]!;
      const sendName = () => assigner.addName('a', `name${dog}`, name(animal), now());
      if (namesFirst) {
        sendName();
        pause();
      }
      const albumId = `album${dog}`;
      assigner.addAlbum('a', albumId, now());
      const count = 1 + Math.floor(random() * 4);
      for (let i = 0; i < count; i++) {
        const image = `#${dog}-${i}`;
        expected[image] = animal;
        const add = () => assigner.addImage('a', image, image, now(), { albumId });
        if (i > 0 && random() < 0.5) {
          late.push({ due: now() + random() * 30_000, add });
        } else {
          add();
        }
      }
      pause();
      if (!namesFirst) {
        sendName();
        pause();
      }
    }
    while (late.length > 0) {
      pause();
    }
    wait(61);
    assert.deepEqual(assigned, expected, `round ${round}`);
  }
});
