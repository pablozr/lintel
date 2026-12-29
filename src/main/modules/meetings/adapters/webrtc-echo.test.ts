import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { echoOf, pcm, RATE, speechLike } from '../domain/test-signals';
import { WAV_HEADER_BYTES, wavHeader } from '../domain/wav';
import { cancelEchoFile } from './webrtc-echo';

const dir = mkdtempSync(join(tmpdir(), 'lintel-eco-'));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

function writeWav(name: string, samples: Int16Array): string {
  const path = join(dir, name);
  writeFileSync(path, Buffer.concat([wavHeader(samples.byteLength), Buffer.from(samples.buffer)]));
  return path;
}

function readWav(path: string): Int16Array {
  const bytes = readFileSync(path);
  return new Int16Array(bytes.buffer.slice(bytes.byteOffset + WAV_HEADER_BYTES, bytes.byteOffset + bytes.length));
}

/** Energia em dB de um trecho, em segundos. */
function energyDb(samples: Int16Array | Float32Array, from: number, to: number, scale = 1): number {
  let sum = 0;
  for (let i = from * RATE; i < to * RATE; i++) sum += (samples[i]! * scale) ** 2;
  return 10 * Math.log10(sum / ((to - from) * RATE) + 1e-12);
}

/** Correlação de dois trechos, com `b` atrasado `lag` amostras. */
function correlation(a: ArrayLike<number>, b: ArrayLike<number>, from: number, to: number, lag = 0): number {
  let ab = 0, aa = 0, bb = 0;
  for (let i = from * RATE; i < to * RATE; i++) {
    ab += a[i]! * b[i - lag]!;
    aa += a[i]! ** 2;
    bb += b[i - lag]! ** 2;
  }
  return ab / Math.sqrt(aa * bb);
}

describe('cancelamento de eco com o AEC3', () => {
  it('tira o som da chamada do microfone e mantém a voz no lugar', async () => {
    // 20 s de chamada; você só fala de 12 s em diante, por cima do eco.
    const system = speechLike(20, 1);
    const user = speechLike(20, 2, 12);
    const micPath = writeWav('mic.wav', pcm(user, echoOf(system, 120, 0.3)));
    const systemPath = writeWav('sistema.wav', pcm(system));
    const outPath = join(dir, 'mic-sem-eco.wav');
    const progress: number[] = [];
    await cancelEchoFile({ micPath, systemPath, outPath, shiftMs: 100 }, (p) => progress.push(p));

    const mic = readWav(micPath);
    const clean = readWav(outPath);
    expect(clean.length).toBe(mic.length);
    expect(progress.at(-1)).toBe(1);
    // Só eco de 6 a 12 s (o motor converge nos primeiros segundos).
    const drop = energyDb(mic, 6, 12) - energyDb(clean, 6, 12);
    expect(drop).toBeGreaterThan(20);
    // A voz continua lá e no mesmo lugar: o atraso do motor foi descontado.
    const lags = Array.from({ length: 41 }, (_, k) => k - 20);
    const voice = lags.map((lag) => correlation(clean, user, 14, 19, lag));
    expect(Math.max(...voice)).toBeGreaterThan(0.7);
    expect(lags[voice.indexOf(Math.max(...voice))]).toBe(0);
  });
});
