import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_FORMATS, BufferSource, BufferTarget, EncodedAudioPacketSource, EncodedPacketSink, Input, Mp4OutputFormat, OggOutputFormat, Output, WebMOutputFormat, type OutputFormat } from 'mediabunny';
import { SAMPLE_RATE } from '../../shared/contracts';
import { HiddenWindowAudioDecoder } from './audio-decoder-window';

/** Onde o salto entra, em segundos do áudio gravado. */
const CUT = 1.5;

/** Os mesmos pacotes em outro contêiner, com os tempos a partir de `CUT` adiantados em `gap` segundos. */
async function remux(recorded: Uint8Array, format: OutputFormat, gap: number): Promise<Buffer> {
  const input = new Input({ formats: ALL_FORMATS, source: new BufferSource(recorded) });
  const track = (await input.getPrimaryAudioTrack())!;
  const output = new Output({ format, target: new BufferTarget() });
  const audio = new EncodedAudioPacketSource((await track.getCodec())!);
  output.addAudioTrack(audio);
  await output.start();
  const decoderConfig = (await track.getDecoderConfig())!;
  for await (const packet of new EncodedPacketSink(track).packets())
    await audio.add(packet.clone({ timestamp: packet.timestamp + (packet.timestamp >= CUT ? gap : 0) }), { decoderConfig });
  await output.finalize();
  return Buffer.from((output.target as BufferTarget).buffer!);
}

/** O CRC de página do ogg. */
function oggCrc(page: Buffer): number {
  let crc = 0;
  for (const byte of page) {
    crc ^= byte << 24;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000_0000 ? (crc << 1) ^ 0x04c1_1db7 : crc << 1;
  }
  return crc >>> 0;
}

/** No ogg o muxer soma as durações: o salto é posto na posição (granule, em 48 kHz) das páginas. */
function oggGap(file: Buffer, gap: number): Buffer {
  for (let at = 0; at < file.length;) {
    const segments = file[at + 26]!;
    const length = 27 + segments + file.subarray(at + 27, at + 27 + segments).reduce((total, value) => total + value, 0);
    const page = file.subarray(at, at + length);
    const granule = page.readBigInt64LE(6);
    if (granule > BigInt(CUT * 48_000)) {
      page.writeBigInt64LE(granule + BigInt(Math.round(gap * 48_000)), 6);
      page.writeUInt32LE(0, 22);
      page.writeUInt32LE(oggCrc(page), 22);
    }
    at += length;
  }
  return file;
}

/** Segundos decodificados e o maior trecho mudo, pelo decodificador de verdade. */
async function decoded(path: string): Promise<{ seconds: number; silence: number }> {
  let samples = 0;
  let run = 0;
  let longest = 0;
  await new HiddenWindowAudioDecoder().decode(path, async (pcm) => {
    for (const value of new Int16Array(pcm.slice().buffer)) {
      run = Math.abs(value) < 100 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    samples += pcm.byteLength / 2;
  }, new AbortController().signal);
  return { seconds: samples / SAMPLE_RATE, silence: longest / SAMPLE_RATE };
}

/**
 * Um salto de tempo entre pacotes vira silêncio, e um arquivo sem salto não ganha nenhum. Só com o
 * Chromium dá para ver: o `AudioDecoder` dele ignora o salto. `record` grava um tom de 3 s.
 */
export async function checkTimeGaps(
  folder: string,
  record: (mimeType: string) => Promise<{ bytes: number[]; seconds: number } | null>,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const cases = [
    ['webm-opus', 'audio/webm;codecs=opus', () => new WebMOutputFormat()],
    ['mp4-aac', 'audio/mp4;codecs=mp4a.40.2', () => new Mp4OutputFormat()],
    ['mp4-opus', 'audio/mp4;codecs=opus', () => new Mp4OutputFormat()],
    ['ogg-opus', 'audio/webm;codecs=opus', () => new OggOutputFormat({ maximumPageDuration: 0.5 })],
  ] as const;
  for (const [name, mimeType, format] of cases) {
    const recorded = await record(mimeType);
    if (!recorded) {
      report[`salto ${name}`] = `o MediaRecorder não grava ${mimeType}: não medido`;
      continue;
    }
    for (const gap of [0, 0.5, 5]) {
      const path = join(folder, `salto-${name}-${gap}`);
      const source = Uint8Array.from(recorded.bytes);
      writeFileSync(path, name === 'ogg-opus' ? oggGap(await remux(source, format(), 0), gap) : await remux(source, format(), gap));
      const result = await decoded(path).catch((error: Error) => error.message);
      report[`salto ${name} ${gap}`] = typeof result === 'string' ? result : { ...result, referencia: recorded.seconds };
      checks[`salto-${name}-${gap}`] =
        typeof result !== 'string' && Math.abs(result.seconds - recorded.seconds - gap) < 0.2 && Math.abs(result.silence - gap) < 0.2;
    }
  }
}
