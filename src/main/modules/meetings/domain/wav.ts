import { SAMPLE_RATE } from '../../../../shared/contracts';

export const WAV_HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;

/** Cabeçalho de um WAV PCM 16 bits mono com `dataBytes` de áudio. */
export function wavHeader(dataBytes: number, sampleRate = SAMPLE_RATE): Uint8Array {
  const header = new Uint8Array(WAV_HEADER_BYTES);
  const view = new DataView(header.buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * BYTES_PER_SAMPLE, true);
  view.setUint16(32, BYTES_PER_SAMPLE, true);
  view.setUint16(34, BYTES_PER_SAMPLE * 8, true);
  ascii(36, 'data');
  view.setUint32(40, dataBytes, true);
  return header;
}

/** O tamanho do áudio que o cabeçalho diz ter. */
export function headerDataBytes(header: Uint8Array): number {
  return new DataView(header.buffer, header.byteOffset, header.byteLength).getUint32(40, true);
}

/**
 * Quanto áudio um WAV realmente tem, pelo tamanho do arquivo. Depois de uma queda o cabeçalho
 * pode estar atrasado; uma amostra pela metade no fim é descartada.
 */
export function dataBytesFromFileSize(fileSize: number): number {
  const bytes = Math.max(0, fileSize - WAV_HEADER_BYTES);
  return bytes - (bytes % BYTES_PER_SAMPLE);
}

export function durationSec(dataBytes: number, sampleRate = SAMPLE_RATE): number {
  return dataBytes / BYTES_PER_SAMPLE / sampleRate;
}
