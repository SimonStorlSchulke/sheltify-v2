import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ProcessedMessages } from './processed-messages.ts';

async function withFile(run: (path: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), 'processed-messages-'));
  try {
    await run(join(dir, 'processed.json'));
  } finally {
    await rm(dir, { recursive: true });
  }
}

test('remembers the messages after a restart', () => withFile(async path => {
  const processed = await ProcessedMessages.load(path);
  await processed.add('a');
  assert.ok((await ProcessedMessages.load(path)).has('a'));
}));

test('saves again after a failed write', () => withFile(async path => {
  const processed = await ProcessedMessages.load(path);
  // a folder in place of the temporary file makes writing fail
  await mkdir(`${path}.tmp`);
  await processed.add('a');
  assert.ok(processed.has('a'));

  await rm(`${path}.tmp`, { recursive: true });
  await processed.add('b');
  const restarted = await ProcessedMessages.load(path);
  assert.ok(restarted.has('a') && restarted.has('b'));
}));
