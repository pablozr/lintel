import { SAMPLE_RATE } from '../../../../shared/contracts';
import { FRAME_MS, frameLevels, SILENCE_DB } from './echo';
import { WAV_HEADER_BYTES, wavHeader } from './wav';

/** O áudio é lido e misturado de 1 MiB (32 s) em 1 MiB, para uma reunião longa não ocupar a memória. */
export const PIECE_BYTES = 1 << 20;

/** Bytes do WAV servido, com `end` incluído, como no cabeçalho HTTP. */
export interface ByteRange {
  start: number;
  end: number;
}

/**
 * O pedaço pedido pelo cabeçalho `Range` num arquivo de `total` bytes. Sem cabeçalho, o arquivo
 * inteiro. Null quando o pedido cai fora do arquivo. Só o primeiro intervalo de uma lista é atendido.
 */
export function byteRange(header: string | null, total: number): ByteRange | null {
  if (header === null) return total > 0 ? { start: 0, end: total - 1 } : null;
  const match = /^bytes=(\d*)-(\d*)/.exec(header.trim());
  if (!match || (match[1] === '' && match[2] === '')) return null;
  let start: number;
  let end: number;
  if (match[1] === '') {
    // `bytes=-500`: os últimos 500.
    start = Math.max(0, total - Number(match[2]));
    end = total - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? total - 1 : Math.min(Number(match[2]), total - 1);
  }
  if (start >= total || end < start) return null;
  return { start, end };
}

/** O intervalo dividido em pedaços de até `size` bytes, em ordem. */
export function* splitRange(range: ByteRange, size = PIECE_BYTES): Generator<ByteRange> {
  for (let start = range.start; start <= range.end; start += size) yield { start, end: Math.min(range.end, start + size - 1) };
}

/** As amostras que cobrem o pedaço, contadas do início do áudio. */
export function sampleSpan(range: ByteRange): { from: number; count: number } {
  const first = Math.max(0, range.start - WAV_HEADER_BYTES);
  const last = range.end - WAV_HEADER_BYTES;
  if (last < 0) return { from: 0, count: 0 };
  const from = Math.floor(first / 2);
  return { from, count: Math.floor(last / 2) - from + 1 };
}

export const FRAME_SAMPLES = (FRAME_MS * SAMPLE_RATE) / 1000;
/** A trilha calada enquanto só a outra fala cai 12 dB: some o ruído e o resto de eco dela. */
export const DUCK_GAIN = 0.25;
/** Uma fala segura a trilha aberta 200 ms depois de parar (e antes de começar), para não bombear entre palavras. */
const HOLD_FRAMES = 20;
/** O ganho muda numa rampa de ~100 ms (média de 5 quadros para cada lado), sem estalo. */
const RAMP_FRAMES = 5;
/**
 * Quanto áudio ler antes e depois de um pedaço para o ganho dele sair igual ao do arquivo inteiro.
 * O ganho de um quadro só depende dos quadros a até HOLD + RAMP dele.
 */
export const DUCK_PAD_SAMPLES = (HOLD_FRAMES + RAMP_FRAMES + 2) * FRAME_SAMPLES;

/**
 * O ganho de cada trilha a cada quadro de 10 ms (ADR-0015: o ducking só existe na reprodução).
 * Fala só uma trilha: a outra abaixa. Falam as duas, ou nenhuma: as duas ficam inteiras.
 */
export function duckGains(levels: readonly Float32Array[]): Float32Array[] {
  const frames = Math.max(0, ...levels.map((l) => l.length));
  const held = levels.map((l) => {
    const out = new Uint8Array(frames);
    for (let f = 0; f < l.length; f++) {
      if (l[f]! <= SILENCE_DB) continue;
      out.fill(1, Math.max(0, f - HOLD_FRAMES), Math.min(frames, f + HOLD_FRAMES + 1));
    }
    return out;
  });
  return held.map((own, t) => {
    const raw = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      const othersTalk = held.some((other, o) => o !== t && other[f] === 1);
      raw[f] = othersTalk && own[f] === 0 ? DUCK_GAIN : 1;
    }
    const smooth = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      let sum = 0;
      for (let k = -RAMP_FRAMES; k <= RAMP_FRAMES; k++) sum += raw[Math.max(0, Math.min(frames - 1, f + k))]!;
      smooth[f] = sum / (2 * RAMP_FRAMES + 1);
    }
    return smooth;
  });
}

/**
 * As trilhas somadas, para ouvir a reunião inteira (ADR-0015: no disco elas ficam separadas).
 * Com mais de uma trilha, entra o ducking de `duckGains`; os quadros são contados do começo de
 * `tracks`, que precisa começar num múltiplo de FRAME_SAMPLES do arquivo para o ganho bater
 * entre pedaços. Uma trilha mais curta completa com silêncio; a soma satura em vez de dar a volta.
 */
export function mixTracks(tracks: readonly Int16Array[], samples: number): Int16Array {
  const gains = tracks.length > 1 ? duckGains(tracks.map((t) => frameLevels(t))) : null;
  const out = new Int16Array(samples);
  for (let i = 0; i < samples; i++) {
    let sum = 0;
    for (let t = 0; t < tracks.length; t++) sum += (tracks[t]![i] ?? 0) * (gains ? gainAt(gains[t]!, i) : 1);
    out[i] = Math.max(-32768, Math.min(32767, Math.round(sum)));
  }
  return out;
}

/** O ganho na amostra `i`, interpolado entre os centros dos quadros. */
function gainAt(gains: Float32Array, i: number): number {
  if (gains.length === 0) return 1;
  const pos = i / FRAME_SAMPLES - 0.5;
  const f = Math.max(0, Math.min(gains.length - 1, Math.floor(pos)));
  const next = Math.min(gains.length - 1, f + 1);
  const t = Math.max(0, Math.min(1, pos - f));
  return gains[f]! + (gains[next]! - gains[f]!) * t;
}

/** Quantas barras tem a onda da transcrição. */
export const WAVEFORM_BARS = 120;

/** Acumula em `peaks` o maior valor absoluto de cada barra, para um bloco que começa na amostra `from`. */
export function addPeaks(peaks: Float32Array, block: Int16Array, from: number, total: number): void {
  if (total <= 0 || peaks.length === 0) return;
  // A primeira amostra da próxima barra é ceil((barra + 1) * total / barras).
  // Calcula a fronteira uma vez por barra, mesmo quando o bloco começa no meio dela.
  let i = 0;
  while (i < block.length) {
    const bar = Math.min(peaks.length - 1, Math.floor(((from + i) * peaks.length) / total));
    const nextBarStart = Math.ceil(((bar + 1) * total) / peaks.length);
    const end = bar === peaks.length - 1 ? block.length : Math.min(block.length, nextBarStart - from);
    let max = 0;
    for (; i < end; i++) max = Math.max(max, Math.abs(block[i]!));
    peaks[bar] = Math.max(peaks[bar]!, max / 32768);
  }
}

/** A altura de cada barra, de 0 a 1, na mesma escala em dB do medidor da gravação (-60 a 0 dBFS). */
export function waveformHeights(peaks: Float32Array): number[] {
  return [...peaks].map((p) => (p <= 0 ? 0 : Math.max(0, Math.min(1, (20 * Math.log10(p) + 60) / 60))));
}

/**
 * Os bytes do pedaço de um WAV de `dataBytes` de áudio: o cabeçalho, se o pedaço o pega, e o PCM
 * de `pcm`, que começa na amostra `from` (de `sampleSpan`).
 */
export function wavSlice(range: ByteRange, dataBytes: number, pcm: Int16Array, from: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(range.end - range.start + 1);
  if (range.start < WAV_HEADER_BYTES) out.set(wavHeader(dataBytes).subarray(range.start, range.end + 1));
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const pcmStart = WAV_HEADER_BYTES + from * 2;
  const start = Math.max(range.start, pcmStart);
  if (start <= range.end) {
    const pcmSlice = bytes.subarray(start - pcmStart, range.end + 1 - pcmStart);
    out.set(pcmSlice, start - range.start);
  }
  return out;
}
