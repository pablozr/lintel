import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { packSpans } from '../domain/speakers';
import { wavHeader } from '../domain/wav';
import { readPacked } from './read-packed';

it('cola a fala em blocos, preserva as pausas e completa um WAV truncado com silêncio', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lintel-packed-'));
  const path = join(dir, 'mic.wav');
  try {
    expect(await readPacked(path, [])).toHaveLength(0);
    const pcm = Int16Array.from({ length: 40_003 }, (_, i) => i * 71 - 32768);
    await writeFile(path, Buffer.concat([wavHeader(pcm.byteLength), Buffer.from(pcm.buffer), Buffer.of(255)]));
    const packed = packSpans([{ startMs: 10, endMs: 2050 }, { startMs: 2400, endMs: 2700 }]);
    const expected = new Float32Array(2840 * 16);
    expected.set(Float32Array.from(pcm.subarray(160, 2050 * 16), (v) => v / 32768));
    expected.set(Float32Array.from(pcm.subarray(2400 * 16), (v) => v / 32768), 2540 * 16);
    expect(Buffer.from((await readPacked(path, packed)).buffer).equals(Buffer.from(expected.buffer))).toBe(true);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
