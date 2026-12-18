import { SAMPLE_RATE } from '../../../../shared/contracts';

/** A detecção olha os primeiros 30 s em que a chamada tem som (ADR-0019). */
export const LEAK_WINDOW_MS = 30_000;
/** O maior atraso procurado entre a trilha do sistema e o microfone. Caixa Bluetooth passa de 200 ms. */
export const MAX_DELAY_MS = 500;
/** Quanto áudio das duas trilhas a detecção precisa a partir do primeiro som da chamada. */
export const LEAK_PROBE_SAMPLES = ((LEAK_WINDOW_MS + MAX_DELAY_MS) * SAMPLE_RATE) / 1000;
/** Na passada final, o primeiro som da chamada é procurado nos 5 primeiros minutos. */
export const LEAK_SEARCH_SAMPLES = 5 * 60 * SAMPLE_RATE;

export const FRAME_MS = 10;
const FRAME_SAMPLES = (FRAME_MS * SAMPLE_RATE) / 1000;
/** Abaixo de -50 dBFS o quadro é silêncio. */
export const SILENCE_DB = -50;
/** Piso do envelope: o ruído do microfone abaixo disso não pesa na correlação. */
const FLOOR_DB = -70;
/**
 * Correlação a partir da qual o microfone está captando a chamada. Nos sinais de teste, de fone
 * fica abaixo de 0,08 e o eco a -30 dB da voz dá 0,14; a gravação real do eval ajusta.
 */
const LEAK_CORRELATION = 0.1;
/** Com menos de 5 s de som da chamada na janela, não dá para julgar. */
const MIN_ACTIVE_FRAMES = 5_000 / FRAME_MS;
/** A referência é adiantada um pouco menos que o atraso medido: o motor precisa dela antes do eco. */
const ALIGN_MARGIN_MS = 20;

export interface LeakCheck {
  /** O microfone está captando o som da chamada. */
  leak: boolean;
  /** O atraso do som da chamada até o microfone, em passos de 10 ms. */
  delayMs: number;
  /** A correlação dos envelopes no melhor atraso, de -1 a 1. */
  correlation: number;
}

/** O nível de cada quadro de 10 ms, em dBFS, com piso. */
export function frameLevels(pcm: Int16Array): Float32Array {
  const frames = Math.floor(pcm.length / FRAME_SAMPLES);
  const levels = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let i = f * FRAME_SAMPLES; i < (f + 1) * FRAME_SAMPLES; i++) sum += (pcm[i]! / 32768) ** 2;
    levels[f] = Math.max(FLOOR_DB, 10 * Math.log10(sum / FRAME_SAMPLES || 1e-12));
  }
  return levels;
}

/** Se algum quadro passa do silêncio. */
export function hasSound(pcm: Int16Array): boolean {
  return frameLevels(pcm).some((level) => level > SILENCE_DB);
}

/**
 * Mede se o microfone capta a chamada (ADR-0019). As duas trilhas começam na mesma amostra. A
 * janela vai do primeiro som da chamada até 30 s depois; em cada atraso até 500 ms, compara a
 * variação do nível da chamada, quadro a quadro, com a do microfone. Envelope em vez da onda: o
 * caminho pela sala filtra o som, mas não muda quando ele começa e para. A variação em vez do
 * nível: o nível das duas trilhas sobe e desce devagar e se parece por acaso. Só contam os quadros
 * com som da chamada; a voz do usuário fica de ruído. Null quando a chamada tem som de menos.
 */
export function detectLeak(mic: Int16Array, system: Int16Array): LeakCheck | null {
  const sys = frameLevels(system);
  const mics = frameLevels(mic);
  const start = sys.findIndex((level) => level > SILENCE_DB);
  if (start < 0) return null;
  const maxLag = MAX_DELAY_MS / FRAME_MS;
  const length = Math.min(LEAK_WINDOW_MS / FRAME_MS, sys.length - start, mics.length - start - maxLag);
  if (length <= 0) return null;
  const window = sys.subarray(start, start + length);
  if (window.filter((level) => level > SILENCE_DB).length < MIN_ACTIVE_FRAMES) return null;

  const frames: number[] = [];
  for (let i = 1; i < length; i++) if (window[i]! > SILENCE_DB || window[i - 1]! > SILENCE_DB) frames.push(i);
  const change = (levels: Float32Array, offset: number) =>
    Float32Array.from(frames, (i) => levels[offset + i]! - levels[offset + i - 1]!);
  const reference = change(sys, start);
  let best = { lag: 0, correlation: -1 };
  for (let lag = 0; lag <= maxLag; lag++) {
    const correlation = pearson(reference, change(mics, start + lag));
    if (correlation > best.correlation) best = { lag, correlation };
  }
  const correlation = Math.round(best.correlation * 1000) / 1000;
  return { leak: correlation >= LEAK_CORRELATION, delayMs: best.lag * FRAME_MS, correlation };
}

/** Sem fone o eco é certo; de fone, só se a detecção achou vazamento (ADR-0019). */
export function needsEchoCancel(headphones: boolean, check: LeakCheck | null): boolean {
  return !headphones || !!check?.leak;
}

/**
 * Quanto adiantar a referência antes do motor. Só com vazamento medido: sem ele o atraso é
 * ruído, e o motor acha o atraso sozinho.
 */
export function referenceShiftMs(check: LeakCheck | null): number {
  return check?.leak ? Math.max(0, check.delayMs - ALIGN_MARGIN_MS) : 0;
}

function pearson(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i]!;
    mb += b[i]!;
  }
  ma /= n;
  mb /= n;
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i]! - ma;
    const db = b[i]! - mb;
    ab += da * db;
    aa += da * da;
    bb += db * db;
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}
