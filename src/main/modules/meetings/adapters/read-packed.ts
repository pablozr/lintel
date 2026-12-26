import { open } from 'node:fs/promises';
import { SAMPLE_RATE } from '../../../../shared/contracts';
import type { PackedSpan } from '../domain/speakers';
import { WAV_HEADER_BYTES } from '../domain/wav';

const msToSamples = (ms: number) => Math.round((ms * SAMPLE_RATE) / 1000);

/** A passada final lê só a fala, com um único arquivo aberto e até um segundo de PCM temporário. */
export async function readPacked(path: string, packed: readonly PackedSpan[]): Promise<Float32Array> {
  const last = packed.at(-1);
  if (!last) return new Float32Array();
  const samples = new Float32Array(msToSamples(last.packedMs + last.lengthMs));
  const pcm = new Int16Array(SAMPLE_RATE);
  const bytes = new Uint8Array(pcm.buffer);
  const file = await open(path, 'r');
  try {
    for (const span of packed) {
      let at = msToSamples(span.packedMs);
      let position = WAV_HEADER_BYTES + msToSamples(span.sourceMs) * Int16Array.BYTES_PER_ELEMENT;
      const end = Math.min(samples.length, at + msToSamples(span.lengthMs));
      while (at < end) {
        const blockSamples = Math.min(end - at, pcm.length);
        const size = blockSamples * Int16Array.BYTES_PER_ELEMENT;
        let read = 0;
        while (read < size) {
          const { bytesRead } = await file.read(bytes, read, size - read, position + read);
          if (!bytesRead) break;
          read += bytesRead;
        }
        const samplesRead = Math.floor(read / Int16Array.BYTES_PER_ELEMENT);
        for (let i = 0; i < samplesRead; i++) samples[at++] = pcm[i]! / 32768;
        if (read < size) break;
        position += read;
      }
    }
    return samples;
  } finally {
    await file.close();
  }
}
