import type { SampleRange } from './diarize-windows';

/** O que o TitaNet espera: 80 faixas mel, quadros de 25 ms a cada 10 ms, em 16 kHz. */
export const VOICE_BANDS = 80;
const FRAME = 400;
const HOP = 160;
const FFT = 512;
const BINS = FFT / 2 + 1;
const PREEMPHASIS = 0.97;
const FLOOR = 1.1920928955078125e-7;
const HIGH_HZ = 7_600;

export function voiceFrames(samples: number): number {
  return samples < FRAME ? 0 : 1 + Math.floor((samples - FRAME) / HOP);
}

const toMel = (hz: number) => (hz <= 1000 ? (hz * 3) / 200 : 15 + 14.545078505785561 * Math.log(hz / 1000));
const toHz = (mel: number) => (mel <= 15 ? (200 / 3) * mel : 1000 * Math.exp((mel - 15) * 0.06875177742094911));

/** Os triângulos do banco mel (escala de Slaney, com área normalizada): onde cada um começa e os pesos. */
const MEL_FILTERS = Array.from({ length: VOICE_BANDS }, (_, band) => {
  const step = toMel(HIGH_HZ) / (VOICE_BANDS + 1);
  const left = toHz(band * step);
  const center = toHz((band + 1) * step);
  const right = toHz((band + 2) * step);
  const weights: number[] = [];
  let first = 0;
  for (let bin = 0; bin < BINS; bin++) {
    const hz = (bin * 16_000) / FFT;
    if (hz <= left || hz >= right) continue;
    if (!weights.length) first = bin;
    const height = hz <= center ? (hz - left) / (center - left) : (right - hz) / (right - center);
    weights.push((height * 2) / (right - left));
  }
  return { first, weights: Float64Array.from(weights) };
});

const WINDOW = Float64Array.from({ length: FRAME }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FRAME));
const COS = Float64Array.from({ length: FFT / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / FFT));
const SIN = Float64Array.from({ length: FFT / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / FFT));
const REVERSED = Uint16Array.from({ length: FFT }, (_, i) => {
  let out = 0;
  for (let bit = 1, rest = i; bit < FFT; bit <<= 1, rest >>= 1) out = (out << 1) | (rest & 1);
  return out;
});

/** FFT complexa de 512 pontos, sobre a entrada já na ordem de bits invertidos. */
function transform(re: Float64Array, im: Float64Array): void {
  for (let size = 2; size <= FFT; size <<= 1) {
    const half = size >> 1;
    const stride = FFT / size;
    for (let start = 0; start < FFT; start += size) {
      for (let k = 0; k < half; k++) {
        const a = start + k;
        const b = a + half;
        const c = COS[k * stride]!;
        const s = SIN[k * stride]!;
        const r = re[b]! * c - im[b]! * s;
        const i = re[b]! * s + im[b]! * c;
        re[b] = re[a]! - r;
        im[b] = im[a]! - i;
        re[a] = re[a]! + r;
        im[a] = im[a]! + i;
      }
    }
  }
}

function loadFrame(samples: Float32Array, start: number, into: Float64Array): void {
  into.fill(0);
  for (let i = 0; i < FRAME; i++) {
    const previous = samples[start + Math.max(0, i - 1)]!;
    into[REVERSED[i]!] = (samples[start + i]! - PREEMPHASIS * previous) * WINDOW[i]!;
  }
}

/** O log-mel do áudio inteiro: `bands[quadro * VOICE_BANDS + faixa]`. */
export interface Spectrogram {
  frames: number;
  bands: Float32Array;
}

/**
 * O log-mel dos quadros `from` até `to`, sem incluir o último, escrito em `bands`. O áudio inteiro passa
 * uma vez só: as janelas da diarização se sobrepõem, e o mesmo instante entra em várias vozes.
 *
 * O sinal é real, então uma FFT complexa processa dois quadros: um na parte real, outro na imaginária.
 * Por isso quem divide o áudio em pedaços corta em quadro par.
 */
export function writeSpectrogram(samples: Float32Array, bands: Float32Array, from: number, to: number): void {
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  const even = new Float64Array(BINS);
  const odd = new Float64Array(BINS);
  for (let frame = from; frame < to; frame += 2) {
    const paired = frame + 1 < to;
    loadFrame(samples, frame * HOP, re);
    if (paired) loadFrame(samples, (frame + 1) * HOP, im);
    else im.fill(0);
    transform(re, im);
    for (let bin = 0; bin < BINS; bin++) {
      const mirror = (FFT - bin) % FFT;
      const evenRe = (re[bin]! + re[mirror]!) / 2;
      const evenIm = (im[bin]! - im[mirror]!) / 2;
      const oddRe = (im[bin]! + im[mirror]!) / 2;
      const oddIm = (re[mirror]! - re[bin]!) / 2;
      even[bin] = evenRe * evenRe + evenIm * evenIm;
      odd[bin] = oddRe * oddRe + oddIm * oddIm;
    }
    writeBands(even, bands, frame);
    if (paired) writeBands(odd, bands, frame + 1);
  }
}

export function voiceSpectrogram(samples: Float32Array): Spectrogram {
  const frames = voiceFrames(samples.length);
  const bands = new Float32Array(frames * VOICE_BANDS);
  writeSpectrogram(samples, bands, 0, frames);
  return { frames, bands };
}

function writeBands(power: Float64Array, bands: Float32Array, frame: number): void {
  for (let band = 0; band < VOICE_BANDS; band++) {
    const { first, weights } = MEL_FILTERS[band]!;
    let energy = 0;
    for (let i = 0; i < weights.length; i++) energy += power[first + i]! * weights[i]!;
    bands[frame * VOICE_BANDS + band] = Math.log(Math.max(energy, FLOOR));
  }
}

/** Os quadros que cabem inteiros nos trechos, arredondando o início de cada trecho para a grade de 10 ms. */
export function framesOf(spectrogram: Spectrogram, ranges: readonly SampleRange[]): number[] {
  return ranges.flatMap(([start, end]) => {
    const first = Math.round(start / HOP);
    const count = Math.min(voiceFrames(end - start), spectrogram.frames - first);
    return Array.from({ length: Math.max(0, count) }, (_, i) => first + i);
  });
}

/**
 * Escreve em `out`, a partir de `offset`, os quadros pedidos: uma linha por faixa, com `stride`
 * posições cada, normalizada para média 0 e desvio 1 como no treino do modelo.
 */
export function writeVoiceFeatures(spectrogram: Spectrogram, frames: readonly number[], out: Float32Array, offset: number, stride: number): void {
  for (let band = 0; band < VOICE_BANDS; band++) {
    const row = offset + band * stride;
    for (let i = 0; i < frames.length; i++) out[row + i] = spectrogram.bands[frames[i]! * VOICE_BANDS + band]!;
    normalizeRow(out, row, frames.length);
  }
}

function normalizeRow(values: Float32Array, start: number, count: number): void {
  let sum = 0;
  for (let i = 0; i < count; i++) sum += values[start + i]!;
  const mean = sum / count;
  let squares = 0;
  for (let i = 0; i < count; i++) squares += (values[start + i]! - mean) ** 2;
  const deviation = Math.sqrt(squares / count) + 1e-5;
  for (let i = 0; i < count; i++) values[start + i] = (values[start + i]! - mean) / deviation;
}
