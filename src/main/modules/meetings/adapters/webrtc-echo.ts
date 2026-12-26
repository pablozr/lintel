import { open, rename, rm, type FileHandle } from 'node:fs/promises';
import WebRtcAec3 from '@ennuicastr/webrtcaec3.js';
import { SAMPLE_RATE } from '../../../../shared/contracts';
import { dataBytesFromFileSize, WAV_HEADER_BYTES, wavHeader } from '../domain/wav';
import type { EchoInput } from '../ports';

/** O AEC3 trabalha a 48 kHz; o pacote reamostra as trilhas de 16 kHz na entrada e na saída. */
const AEC_RATE = 48_000;
/**
 * O atraso que o AEC3 com a reamostragem põe na saída, em amostras de 16 kHz (medido: 165, com
 * qualquer tamanho de bloco). O começo da saída é descartado para as palavras não andarem.
 */
export const AEC_LATENCY = 165;
/** Agrupa o I/O sem mudar os quadros de 10 ms enviados ao motor. */
const BLOCK_SECONDS = 5;
const BLOCK = BLOCK_SECONDS * SAMPLE_RATE;
/**
 * O motor recebe referência e microfone alternados de 10 em 10 ms, como numa chamada. Um segundo
 * inteiro de referência de uma vez estoura o buffer dela e o eco volta em parte dos trechos.
 */
const FRAME = SAMPLE_RATE / 100;
/** O progresso sai a cada 30 s de áudio. */
const PROGRESS_EVERY = 30 / BLOCK_SECONDS;

/**
 * Tira o eco do microfone com o AEC3 do WebRTC compilado para WASM (ADR-0019). A trilha do
 * sistema entra como referência, adiantada por `shiftMs`. A saída vai para um `.part` e só troca
 * de nome no fim: uma queda no meio não deixa um WAV pela metade.
 */
export async function cancelEchoFile(input: EchoInput, onProgress: (fraction: number) => void): Promise<void> {
  const aec3 = await WebRtcAec3();
  const aec = new aec3.AEC3(AEC_RATE, 1, 1);
  const part = `${input.outPath}.part`;
  const mic = await open(input.micPath, 'r');
  const system = await open(input.systemPath, 'r');
  const out = await open(part, 'w');
  let done = false;
  try {
    const micSamples = dataBytesFromFileSize((await mic.stat()).size) / 2;
    const systemSamples = dataBytesFromFileSize((await system.stat()).size) / 2;
    const shift = Math.round((input.shiftMs * SAMPLE_RATE) / 1000);
    await out.write(wavHeader(micSamples * 2), 0, WAV_HEADER_BYTES, 0);

    let skip = AEC_LATENCY;
    let written = 0;
    // Um bloco a mais no fim empurra para fora o que o atraso do motor segurou.
    for (let start = 0, block = 0; written < micSamples; block++) {
      // No fim, basta completar o último quadro e drenar a latência do motor.
      const remaining = micSamples - written + skip;
      const framesNeeded = Math.ceil(remaining / FRAME);
      const count = Math.min(BLOCK, framesNeeded * FRAME);
      const near = await readFloats(mic, start, count, micSamples);
      const far = await readFloats(system, start - shift, count, systemSamples);
      start += count;
      const clean = cancelBlock(aec, near, far);
      const size = clean.length;
      const from = Math.min(skip, size);
      skip -= from;
      const take = Math.min(size - from, micSamples - written);
      if (take > 0) {
        const bytes = toPcm(clean.subarray(from, from + take));
        await out.write(bytes, 0, bytes.byteLength, WAV_HEADER_BYTES + written * 2);
        written += take;
      }
      if (block % PROGRESS_EVERY === PROGRESS_EVERY - 1) onProgress(Math.min(1, written / micSamples));
      if (start > micSamples + BLOCK * 2) throw new Error('O cancelamento de eco não devolveu o áudio inteiro.');
    }
    done = true;
  } finally {
    aec.free();
    await Promise.all([mic.close(), system.close(), out.close()]);
    if (!done) await rm(part, { force: true });
  }
  try {
    await rename(part, input.outPath);
  } catch (error) {
    await rm(part, { force: true });
    throw error;
  }
  onProgress(1);
}

/** Passa um bloco pelo motor em quadros de 10 ms e devolve o que ele soltou. */
function cancelBlock(aec: InstanceType<Awaited<ReturnType<typeof WebRtcAec3>>['AEC3']>, near: Float32Array, far: Float32Array) {
  const rate = { sampleRateIn: SAMPLE_RATE, sampleRateOut: SAMPLE_RATE };
  // O motor escreve direto no bloco. A reamostragem pode mudar o tamanho de cada quadro.
  let clean = new Float32Array(near.length);
  let written = 0;
  for (let at = 0; at < near.length; at += FRAME) {
    aec.analyze([far.subarray(at, at + FRAME)], { sampleRateIn: SAMPLE_RATE });
    const input = [near.subarray(at, at + FRAME)];
    const end = written + aec.processSize(input, rate);
    if (end > clean.length) {
      const larger = new Float32Array(end + FRAME);
      larger.set(clean);
      clean = larger;
    }
    aec.process([clean.subarray(written, end)], input, rate);
    written = end;
  }
  return clean.subarray(0, written);
}

/** `count` amostras a partir de `start`, com zeros fora da trilha (antes do começo ou depois do fim). */
async function readFloats(file: FileHandle, start: number, count: number, total: number): Promise<Float32Array> {
  const floats = new Float32Array(count);
  const from = Math.max(0, start);
  const to = Math.min(total, start + count);
  if (to <= from) return floats;
  // O PCM de 16 bits e o Windows usam little-endian.
  const pcm = new Int16Array(to - from);
  const bytes = Buffer.from(pcm.buffer);
  await file.read(bytes, 0, bytes.length, WAV_HEADER_BYTES + from * 2);
  for (let i = 0; i < to - from; i++) floats[from - start + i] = pcm[i]! / 32768;
  return floats;
}

function toPcm(samples: Float32Array): Buffer {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const value = Math.round(samples[i]! * 32768);
    pcm[i] = Math.max(-32768, Math.min(32767, value));
  }
  return Buffer.from(pcm.buffer);
}
