import { SAMPLE_RATE } from '../../../../shared/contracts';
import { detectLeak, FRAME_MS, frameLevels, LEAK_PROBE_SAMPLES, LEAK_SEARCH_SAMPLES, SILENCE_DB } from '../domain/echo';
import type { MeetingsDeps } from '../ports';

/** Procura o primeiro som em blocos alinhados aos quadros de 10 ms. Só então lê o microfone. */
export async function probeEcho(files: Pick<MeetingsDeps['files'], 'readSamples'>, mic: string, system: string, signal: AbortSignal) {
  const block = 32 * SAMPLE_RATE;
  for (let from = 0; from < LEAK_SEARCH_SAMPLES; from += block) {
    signal.throwIfAborted();
    const count = Math.min(block, LEAK_SEARCH_SAMPLES - from);
    const pcm = await files.readSamples(system, count, from);
    const first = frameLevels(pcm).findIndex((level) => level > SILENCE_DB);
    if (first < 0) {
      if (pcm.length < count) return null;
      continue;
    }
    const offset = first * ((SAMPLE_RATE * FRAME_MS) / 1000);
    const start = from + offset;
    const size = Math.min(LEAK_PROBE_SAMPLES, LEAK_SEARCH_SAMPLES - start);
    const reachedEnd = pcm.length < count;
    const fitsInBlock = offset + size <= pcm.length;
    const reference = fitsInBlock || reachedEnd
      ? pcm.subarray(offset, offset + size)
      : await files.readSamples(system, size, start);
    const microphone = await files.readSamples(mic, size, start);
    return detectLeak(microphone, reference);
  }
  return null;
}
