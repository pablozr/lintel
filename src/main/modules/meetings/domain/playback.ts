import { WAV_HEADER_BYTES, wavHeader } from './wav';

/** Uma resposta parcial leva até 1 MiB (32 s de áudio): o player pede o resto quando precisa. */
export const MAX_RANGE_BYTES = 1 << 20;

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
  return { start, end: Math.min(end, start + MAX_RANGE_BYTES - 1) };
}

/** As amostras que cobrem o pedaço, contadas do início do áudio. */
export function sampleSpan(range: ByteRange): { from: number; count: number } {
  const first = Math.max(0, range.start - WAV_HEADER_BYTES);
  const last = range.end - WAV_HEADER_BYTES;
  if (last < 0) return { from: 0, count: 0 };
  const from = Math.floor(first / 2);
  return { from, count: Math.floor(last / 2) - from + 1 };
}

/**
 * As trilhas somadas, para ouvir a reunião inteira (ADR-0015: no disco elas ficam separadas).
 * Uma trilha mais curta completa com silêncio; a soma satura em vez de dar a volta.
 */
export function mixTracks(tracks: readonly Int16Array[], samples: number): Int16Array {
  const out = new Int16Array(samples);
  for (let i = 0; i < samples; i++) {
    let sum = 0;
    for (const track of tracks) sum += track[i] ?? 0;
    out[i] = Math.max(-32768, Math.min(32767, sum));
  }
  return out;
}

/**
 * Os bytes do pedaço de um WAV de `dataBytes` de áudio: o cabeçalho, se o pedaço o pega, e o PCM
 * de `pcm`, que começa na amostra `from` (de `sampleSpan`).
 */
export function wavSlice(range: ByteRange, dataBytes: number, pcm: Int16Array, from: number): Uint8Array {
  const out = new Uint8Array(range.end - range.start + 1);
  const header = wavHeader(dataBytes);
  for (let i = range.start; i <= Math.min(range.end, WAV_HEADER_BYTES - 1); i++) out[i - range.start] = header[i] ?? 0;
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const pcmStart = WAV_HEADER_BYTES + from * 2;
  for (let i = Math.max(range.start, WAV_HEADER_BYTES); i <= range.end; i++) out[i - range.start] = bytes[i - pcmStart] ?? 0;
  return out;
}
