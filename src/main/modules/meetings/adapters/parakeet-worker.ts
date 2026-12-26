// Processo da passada final com o Parakeet (utilityProcess, ADR-0026). O sherpa-onnx é um addon
// nativo: se ele cair, cai só este processo, e o main começa outro. Recebe uma janela, manda as
// palavras e espera a próxima janela da mesma passada.
import { readFile } from 'node:fs/promises';
import { OfflineRecognizer } from 'sherpa-onnx-node';
import { SAMPLE_RATE } from '../../../../shared/contracts';
import { planChunks, quietestMs, tokenWords } from '../domain/chunks';
import { hotwords, readTokens } from '../domain/hotwords';
import type { Span, Word } from '../domain/span';
import { FsMeetingFiles } from './fs-meeting-files';

export interface ParakeetJob {
  wavPath: string;
  window: Span;
  /** As falas do VAD dentro da janela: o corte dos pedaços cai entre elas. */
  speech: Span[];
  encoder: string;
  decoder: string;
  joiner: string;
  tokens: string;
  threads: number;
  /** Os termos que a busca prefere. Sem nenhum, a decodificação é a mais rápida, sem busca. */
  vocabulary: string[];
}

/** `decodeMs`: o tempo do modelo, sem a carga, para o benchmark. */
export type ParakeetResult = { words: Word[]; decodeMs: number };
export type ParakeetMessage = { done: ParakeetResult } | { error: string };

const msToSamples = (ms: number) => Math.round((ms * SAMPLE_RATE) / 1000);

async function load(job: ParakeetJob) {
  const preferred = job.vocabulary.length ? hotwords(job.vocabulary, readTokens(await readFile(job.tokens, 'utf8'))) : undefined;
  const recognizer = new OfflineRecognizer({
    featConfig: { sampleRate: SAMPLE_RATE, featureDim: 80 },
    modelConfig: {
      transducer: { encoder: job.encoder, decoder: job.decoder, joiner: job.joiner },
      tokens: job.tokens,
      numThreads: job.threads,
      provider: 'cpu',
      debug: 0,
      modelType: 'nemo_transducer',
    },
    ...(preferred ? { decodingMethod: 'modified_beam_search', maxActivePaths: 4 } : { decodingMethod: 'greedy_search' }),
  });
  return { recognizer, preferred };
}

// O main fixa modelos, threads e vocabulário ao abrir a sessão. Cada pedaço ainda tem seu stream.
let loaded: Awaited<ReturnType<typeof load>> | undefined;

async function transcribe(job: ParakeetJob): Promise<ParakeetResult> {
  const { window } = job;
  const pcm = await new FsMeetingFiles().readSamples(job.wavPath, msToSamples(window.endMs - window.startMs), msToSamples(window.startMs));
  loaded ??= await load(job);
  const { recognizer, preferred } = loaded;
  const started = performance.now();
  const words: Word[] = [];
  for (const chunk of planChunks(window, job.speech, (from, to) => quietestMs(pcm, window.startMs, from, to))) {
    const first = msToSamples(chunk.startMs - window.startMs);
    const slice = pcm.subarray(first, Math.min(pcm.length, msToSamples(chunk.endMs - window.startMs)));
    if (slice.length === 0) continue;
    const samples = new Float32Array(slice.length);
    for (let i = 0; i < slice.length; i++) samples[i] = slice[i]! / 32768;
    const stream = preferred ? recognizer.createStream(preferred) : recognizer.createStream();
    stream.acceptWaveform({ sampleRate: SAMPLE_RATE, samples });
    recognizer.decode(stream);
    words.push(...tokenWords(recognizer.getResult(stream), chunk.startMs));
  }
  return { words, decodeMs: performance.now() - started };
}

process.parentPort.on('message', ({ data }: { data: ParakeetJob }) => {
  transcribe(data)
    .then((done) => process.parentPort.postMessage({ done } satisfies ParakeetMessage))
    .catch((error: unknown) =>
      process.parentPort.postMessage({ error: error instanceof Error ? error.message : String(error) } satisfies ParakeetMessage),
    );
});
