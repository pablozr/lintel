import { expect, it } from 'vitest';
import { detectLeak, LEAK_PROBE_SAMPLES, LEAK_SEARCH_SAMPLES } from '../domain/echo';
import { echoOf, pcm, RATE, speechLike } from '../domain/test-signals';
import { probeEcho } from './probe-echo';

it('mantém a medida original nas bordas dos blocos e da busca, sem ler cinco minutos de microfone', async () => {
  for (const delay of [0, 31.9, 32, 72, 290, 301]) {
    const speech = speechLike(delay + 35, 3, delay);
    const system = pcm(speech);
    const mic = pcm(echoOf(speech, 120, 0.2));
    let micSamples = 0;
    const files = {
      async readSamples(path: string, count: number, from = 0) {
        if (path === 'mic') micSamples += count;
        return (path === 'mic' ? mic : system).subarray(from, from + count);
      },
    };
    const expected = detectLeak(mic.subarray(0, LEAK_SEARCH_SAMPLES), system.subarray(0, LEAK_SEARCH_SAMPLES));
    expect(await probeEcho(files, 'mic', 'system', new AbortController().signal)).toEqual(expected);
    expect(micSamples).toBeLessThanOrEqual(LEAK_PROBE_SAMPLES);
    if (delay === 301) expect(micSamples).toBe(0);
  }
});
