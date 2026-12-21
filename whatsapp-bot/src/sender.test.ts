import assert from 'node:assert/strict';
import { test } from 'node:test';
import { senderId, withTimeout } from './sender.ts';

const group = '120363012345678901@g.us';

test('one person gets the same id whether addressed by phone number or LID, with or without device', () => {
  const ids = [
    { remoteJid: group, participant: '4915112345678@s.whatsapp.net' },
    { remoteJid: group, participant: '4915112345678:3@s.whatsapp.net' },
    { remoteJid: group, participant: '123456789012345@lid', participantAlt: '4915112345678@s.whatsapp.net' },
    { remoteJid: group, participant: '4915112345678@s.whatsapp.net', participantAlt: '123456789012345@lid' },
  ].map(senderId);
  assert.deepEqual(new Set(ids), new Set(['4915112345678@s.whatsapp.net']));
});

test('own messages all get the same id', () => {
  assert.equal(senderId({ remoteJid: group, fromMe: true, participant: '123456789012345@lid' }), 'me');
  assert.equal(senderId({ remoteJid: group, fromMe: true, participant: '4915112345678@s.whatsapp.net' }), 'me');
});

test('different people get different ids', () => {
  assert.notEqual(
    senderId({ remoteJid: group, participant: '4915112345678@s.whatsapp.net' }),
    senderId({ remoteJid: group, participant: '4917699999999@s.whatsapp.net' }),
  );
});

test('withTimeout rejects a promise that never settles', async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 20, 'Test'), /Test: keine Antwort/);
  assert.equal(await withTimeout(Promise.resolve(42), 20, 'Test'), 42);
});
