import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { modelRevision, windowDigest } from './window-digest';

const window = { startMs: 0, endMs: 1000 };
const job = {
  wavPath: 'mic.wav', window, speech: [window], threads: 3, vocabulary: ['SAP'],
  encoder: 'encoder', decoder: 'decoder', joiner: 'joiner', tokens: 'tokens',
};

it('só aceita a mesma janela, sinal, corte, trilha, threads, vocabulário e modelos', () => {
  const pcm = new Int16Array(16_000);
  const key = windowDigest(job, pcm, 'v1');
  expect(windowDigest(structuredClone(job), pcm.slice(), 'v1')).toBe(key);
  for (const change of [
    { window: { startMs: 1, endMs: 1001 } }, { speech: [] }, { threads: 2 },
    { vocabulary: ['SAP', 'CRM'] }, { wavPath: 'sistema.wav' },
  ]) expect(windowDigest({ ...job, ...change }, pcm, 'v1')).not.toBe(key);
  expect(windowDigest(job, pcm, 'v2')).not.toBe(key);
  pcm[15_999] = 1;
  expect(windowDigest(job, pcm, 'v1')).not.toBe(key);
});

it('uma troca de modelo na mesma pasta invalida a revisão', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lintel-models-'));
  try {
    const path = join(dir, 'model');
    const input = { ...job, encoder: path, decoder: path, joiner: path, tokens: path };
    await writeFile(path, 'antes');
    const revision = await modelRevision(input);
    await writeFile(path, 'depois');
    expect(await modelRevision(input)).not.toBe(revision);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
