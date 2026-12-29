// Processo da passada final na placa de vídeo (utilityProcess, ADR-0039). Se o driver cair, cai só este
// processo, e o adapter volta para a CPU. Cada metade do encoder e o texto têm a sua thread:
// enquanto a placa codifica um lote, a CPU prepara o seguinte e decodifica o anterior.
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { SAMPLE_RATE } from '../../../../shared/contracts';
import { planChunks, quietestMs, tokenWords, type TokenResult } from '../domain/chunks';
import type { Span, Word } from '../domain/span';
import { FsMeetingFiles } from './fs-meeting-files';
import { ENCODER_BATCH, ENCODER_FRAMES, MEL_BANDS } from './gpu-batches';
import { assertSameResult, checkPattern, ENCODER_REFERENCE, REFERENCE_CHANNEL_STEP, REFERENCE_FRAME } from './gpu-self-check';
import { EncoderEnd, EncoderStart, ParakeetText, type EncodedChunk, type MelBatch } from './onnx-parakeet';
import { answerLane, messageOf, WorkerLane } from './worker-lane';

export type GpuParakeetJob =
  | { kind: 'abrir'; encoder: readonly [string, string]; mel: string; decoderJoint: string; tokens: string; threads: number }
  | { kind: 'transcrever'; wavPath: string; window: Span; speech: Span[] };
export type GpuParakeetResult = { words: Word[] };

/** Quantos lotes o decoder espera juntar: passo a passo, muitos pedaços custam quase o mesmo que um. */
const DECODE_BATCHES = 4;
/**
 * O lote tem 41 s de áudio, e a CPU leva perto de 5 s nele. Uma placa integrada fraca que passe disto
 * não compensa a memória que ocupa.
 */
const MAX_BATCH_MS = 2_500;

/** O que cada thread abre. */
type LaneModels =
  | { lane: 'texto'; mel: string; decoderJoint: string; tokens: string; threads: number }
  | { lane: 'começo' | 'fim'; path: string };
type Hidden = { chunks: number; lengths: MelBatch['lengths']; half: Float32Array };
type Answer = (request: never) => Promise<unknown>;

const msToSamples = (ms: number) => Math.round((ms * SAMPLE_RATE) / 1000);

const startLane = (models: LaneModels) => new WorkerLane(__filename, models, models.lane);

async function openLane(models: LaneModels): Promise<Answer> {
  if (models.lane === 'texto') {
    const text = await ParakeetText.open(models, models.threads);
    return (request: { chunks: Float32Array[] } | { encoded: EncodedChunk[] }) =>
      'chunks' in request ? text.listen(request.chunks) : text.write(request.encoded);
  }
  if (models.lane === 'começo') {
    const start = await EncoderStart.open(models.path);
    return (batch: MelBatch) => start.run(batch);
  }
  const end = await EncoderEnd.open(models.path);
  return ({ half, ...batch }: Hidden) => end.run(batch, half);
}

/** As duas metades do encoder. Enquanto a segunda termina um lote, a primeira já começa o seguinte. */
class Encoder {
  constructor(
    private readonly start: WorkerLane,
    private readonly end: WorkerLane,
  ) {}

  async encode(batch: MelBatch): Promise<EncodedChunk[]> {
    const half = await this.start.ask<Float32Array>(batch);
    return this.end.ask({ chunks: batch.chunks, lengths: batch.lengths, half } satisfies Hidden);
  }
}

let engine: { text: WorkerLane; encoder: Promise<Encoder> } | undefined;

async function openEncoder(paths: readonly [string, string]): Promise<Encoder> {
  const start = startLane({ lane: 'começo', path: paths[0] });
  const end = startLane({ lane: 'fim', path: paths[1] });
  const encoder = new Encoder(start, end);
  await Promise.all([start.ready, end.ready]);
  const started = performance.now();
  const encoded = await encoder.encode({
    chunks: ENCODER_BATCH,
    values: checkPattern(ENCODER_BATCH, MEL_BANDS, ENCODER_FRAMES),
    lengths: new BigInt64Array(ENCODER_BATCH).fill(BigInt(ENCODER_FRAMES)),
  });
  const elapsed = performance.now() - started;
  encoded.forEach(assertEncoded);
  if (elapsed > MAX_BATCH_MS) throw new Error(`A placa de vídeo é lenta para a transcrição (${Math.round(elapsed)} ms por lote).`);
  return encoder;
}

function assertEncoded({ frames, values }: EncodedChunk): void {
  const width = values.length / frames;
  const sample = ENCODER_REFERENCE.map((_, i) => values[REFERENCE_FRAME * width + i * REFERENCE_CHANNEL_STEP]!);
  assertSameResult('Parakeet', sample, ENCODER_REFERENCE);
}

async function transcribe({ wavPath, window, speech }: Extract<GpuParakeetJob, { kind: 'transcrever' }>): Promise<GpuParakeetResult> {
  if (!engine) throw new Error('A transcrição na placa não foi aberta.');
  const { text } = engine;
  const pcm = await new FsMeetingFiles().readSamples(wavPath, msToSamples(window.endMs - window.startMs), msToSamples(window.startMs));
  const chunks = planChunks(window, speech, (from, to) => quietestMs(pcm, window.startMs, from, to)).flatMap((chunk) => {
    const first = msToSamples(chunk.startMs - window.startMs);
    const slice = pcm.subarray(first, Math.min(pcm.length, msToSamples(chunk.endMs - window.startMs)));
    return slice.length ? [{ startMs: chunk.startMs, samples: Float32Array.from(slice, (value) => value / 32768) }] : [];
  });

  // Tudo vai para a fila de uma vez: a faixa mel dos próximos lotes sai enquanto a placa codifica este.
  const batches: Promise<MelBatch>[] = [];
  for (let i = 0; i < chunks.length; i += ENCODER_BATCH) batches.push(text.ask({ chunks: chunks.slice(i, i + ENCODER_BATCH).map((c) => c.samples) }));

  const encoder = await engine.encoder;
  const written: Promise<TokenResult[]>[] = [];
  let encoded: EncodedChunk[] = [];
  const encoding = batches.map(async (batch) => encoder.encode(await batch));
  encoding.forEach((batch) => batch.catch(() => {}));
  for (const [i, batch] of encoding.entries()) {
    encoded.push(...(await batch));
    if ((i + 1) % DECODE_BATCHES === 0 || i === encoding.length - 1) {
      written.push(text.ask({ encoded }));
      encoded = [];
    }
  }
  const results = (await Promise.all(written)).flat();
  return { words: results.flatMap((result, i) => tokenWords(result, chunks[i]!.startMs)) };
}

async function handle(job: GpuParakeetJob): Promise<GpuParakeetResult> {
  if (job.kind === 'transcrever') return transcribe(job);
  // Abrir não espera o encoder: uma falha dele aparece no primeiro pedido de transcrição.
  const encoder = openEncoder(job.encoder);
  encoder.catch(() => {});
  const { mel, decoderJoint, tokens, threads } = job;
  engine = { text: startLane({ lane: 'texto', mel, decoderJoint, tokens, threads }), encoder };
  return { words: [] };
}

if (isMainThread) {
  process.parentPort.on('message', ({ data }: { data: GpuParakeetJob }) => {
    handle(data)
      .then((done) => process.parentPort.postMessage({ done }))
      .catch((error: unknown) => process.parentPort.postMessage({ error: messageOf(error) }));
  });
} else if (parentPort) {
  answerLane(parentPort, openLane(workerData as LaneModels));
}
