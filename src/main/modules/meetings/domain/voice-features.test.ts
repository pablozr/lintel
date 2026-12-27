import { expect, it } from 'vitest';
import { framesOf, VOICE_BANDS, voiceFrames, voiceSpectrogram, writeSpectrogram, writeVoiceFeatures } from './voice-features';

const tone = (hz: number, samples: number) => Float32Array.from({ length: samples }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / 16_000));

it('põe um tom na faixa certa, igual nos quadros pares e ímpares', () => {
  const loudest = (hz: number) => {
    const { bands, frames } = voiceSpectrogram(tone(hz, 16_000));
    return Array.from({ length: frames }, (_, frame) => {
      const row = [...bands.subarray(frame * VOICE_BANDS, (frame + 1) * VOICE_BANDS)];
      return row.indexOf(Math.max(...row));
    });
  };
  const low = loudest(300);
  const high = loudest(3_000);
  expect(low).toHaveLength(98);
  expect(new Set(low.slice(1)).size).toBe(1);
  expect(high[5]!).toBeGreaterThan(low[5]! + 20);
});

it('só conta quadros que cabem inteiros', () => {
  expect([voiceFrames(399), voiceFrames(400), voiceFrames(560)]).toEqual([0, 1, 2]);
  const spectrogram = voiceSpectrogram(tone(300, 1_600));
  expect(framesOf(spectrogram, [[0, 100], [320, 880], [1_280, 9_999]])).toEqual([2, 3]);
});

it('normaliza cada faixa e deixa o resto do lote em zero', () => {
  const spectrogram = voiceSpectrogram(Float32Array.from({ length: 4_000 }, (_, i) => Math.sin(i * i)));
  const out = new Float32Array(VOICE_BANDS * 30);
  writeVoiceFeatures(spectrogram, [0, 1, 2, 3, 4, 5], out, 0, 30);
  const row = out.subarray(30 * 7, 30 * 8);
  const voiced = [...row.subarray(0, 6)];
  expect(voiced.reduce((a, b) => a + b, 0) / 6).toBeCloseTo(0, 4);
  expect(Math.sqrt(voiced.reduce((a, b) => a + b * b, 0) / 6)).toBeCloseTo(1, 3);
  expect([...row.subarray(6)]).toEqual(new Array(24).fill(0));
});

it('o espectrograma feito em pedaços é igual ao inteiro', () => {
  const samples = tone(300, 4_000);
  const whole = voiceSpectrogram(samples);
  const bands = new Float32Array(whole.bands.length);
  writeSpectrogram(samples, bands, 10, whole.frames);
  writeSpectrogram(samples, bands, 0, 10);
  expect(bands).toEqual(whole.bands);
});
