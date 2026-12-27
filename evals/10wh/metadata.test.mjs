import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { readMetadata } from './metadata.mjs';

test('aceita o limite exato e recusa bytes excedentes antes da verificação', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'lintel-signature-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'manifest.sig');
  const bytes = Buffer.alloc(64, 1);
  await writeFile(path, bytes);
  assert.deepEqual(await readMetadata(path, 64), bytes);
  await writeFile(path, Buffer.alloc(65));
  await assert.rejects(readMetadata(path, 64), /Metadados inválidos/);
});
