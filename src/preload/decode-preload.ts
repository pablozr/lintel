/// <reference lib="dom" />
// Roda na janela oculta: lê o arquivo por faixas, decodifica com o WebCodecs do Chromium e devolve
// PCM ao main em blocos (ADR-0046). O arquivo é entrada não confiável: este processo é o sandbox.
import { ipcRenderer } from 'electron';
import { ALL_FORMATS, AudioSampleSink, CustomSource, Input } from 'mediabunny';
import { decodeChannels, type DecodeJob, type DecodeResult } from '../shared/audio/decode-protocol';
import { PcmStream } from '../shared/audio/pcm-stream';

async function run(): Promise<DecodeResult> {
  const job = (await ipcRenderer.invoke(decodeChannels.job)) as DecodeJob;
  const input = new Input({
    formats: ALL_FORMATS,
    source: new CustomSource({
      getSize: () => job.size,
      read: (start, end) => ipcRenderer.invoke(decodeChannels.read, start, end),
      maxCacheSize: 8 * 1024 * 1024,
      prefetchProfile: 'fileSystem',
    }),
  });
  if (!(await input.canRead())) return { error: 'formato' };
  const track = await input.getPrimaryAudioTrack();
  if (!track) return { error: 'sem-audio' };
  if (!(await track.getCodec()) || !(await track.canDecode())) return { error: 'codec' };
  const seconds = await track.getDurationFromMetadata();
  if (job.mode === 'probe') return { error: null, seconds };

  const stream = new PcmStream(job.outRate, job.maxSeconds);
  const send = async (blocks: Iterable<Uint8Array>) => {
    // Espera o main gravar: a memória não cresce com o tamanho do arquivo.
    for (const block of blocks) await ipcRenderer.invoke(decodeChannels.pcm, block);
  };
  let planes: Float32Array[] = [];
  for await (const sample of new AudioSampleSink(track).samples()) {
    const { numberOfFrames: frames, numberOfChannels, sampleRate, timestamp } = sample;
    if (planes.length !== numberOfChannels || (planes[0]?.length ?? 0) < frames)
      planes = Array.from({ length: numberOfChannels }, () => new Float32Array(frames));
    const channels = planes.map((plane, planeIndex) => {
      sample.copyTo(plane, { planeIndex, format: 'f32-planar' });
      return plane.subarray(0, frames);
    });
    sample.close();
    await send(stream.push(channels, sampleRate, timestamp));
  }
  await send(stream.finish());
  return { error: null, seconds };
}

function failure(error: unknown): DecodeResult {
  const message = error instanceof Error ? error.message : String(error);
  return { error: message === 'longo' ? 'longo' : /unsupported.*format/i.test(message) ? 'formato' : 'corrompido' };
}

void run()
  .catch(failure)
  .then((result) => ipcRenderer.invoke(decodeChannels.done, result));
