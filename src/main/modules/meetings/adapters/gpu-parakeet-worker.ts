// Processo da passada final na placa de vídeo (utilityProcess, ADR-0039). Se o driver cair, cai só este
// processo, e o adapter volta para a CPU. O encoder roda nesta thread e o texto em outra: enquanto a
// placa codifica um lote, a CPU prepara o seguinte e decodifica o anterior.
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { SAMPLE_RATE } from '../../../../shared/contracts';
import { planChunks, quietestMs, tokenWords, type TokenResult } from '../domain/chunks';
import type { Span, Word } from '../domain/span';
import { FsMeetingFiles } from './fs-meeting-files';
import { ENCODER_BATCH, ENCODER_FRAMES, MEL_BANDS } from './gpu-batches';
import { assertSameResult, checkPattern, ENCODER_REFERENCE, REFERENCE_CHANNEL_STEP, REFERENCE_FRAME } from './gpu-self-check';
import { ParakeetEncoder, ParakeetText, type EncodedChunk, type MelBatch } from './onnx-parakeet';

export type GpuParakeetJob =
  | { kind: 'abrir'; encoder: string; mel: string; decoderJoint: string; tokens: string; threads: number }
  | { kind: 'transcrever'; wavPath: string; window: Span; speech: Span[] };
export type GpuParakeetResult = { words: Word[] };

/** Quantos lotes o decoder espera juntar: passo a passo, muitos pedaços custam quase o mesmo que um. */
const DECODE_BATCHES = 4;
/**
 * O lote tem 41 s de áudio, e a CPU leva perto de 5 s nele. Uma placa integrada fraca que passe disto
 * não compensa a memória que ocupa.
 */
const MAX_BATCH_MS = 2_500;

type TextRequest = { id: number; chunks: Float32Array[] } | { id: number; encoded: EncodedChunk[] };
type TextReply = { id: number; result: MelBatch | TokenResult[] } | { id: number; error: string };

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const msToSamples = (ms: number) => Math.round((ms * SAMPLE_RATE) / 1000);

/** Os pedidos à thread do texto, respondidos na ordem em que chegam. */
class TextThread {
  private readonly waiting = new Map<number, { resolve: (value: never) => void; reject: (error: Error) => void }>();
  private last = 0;
  private failure: Error | null = null;

  private constructor(private readonly worker: Worker) {
    worker.on('message', (reply: TextReply) => {
      const request = this.waiting.get(reply.id);
      this.waiting.delete(reply.id);
      if ('error' in reply) request?.reject(new Error(reply.error));
      else request?.resolve(reply.result as never);
    });
    const fail = (error: Error) => {
      this.failure ??= error;
      for (const { reject } of this.waiting.values()) reject(error);
      this.waiting.clear();
    };
    worker.on('error', fail);
    worker.on('exit', () => fail(new Error('A thread do texto parou.')));
  }

  static start(models: { mel: string; decoderJoint: string; tokens: string; threads: number }): TextThread {
    return new TextThread(new Worker(__filename, { workerData: models }));
  }

  listen(chunks: Float32Array[]): Promise<MelBatch> {
    return this.ask({ chunks });
  }

  write(encoded: EncodedChunk[]): Promise<TokenResult[]> {
    return this.ask({ encoded });
  }

  private ask<Result>(request: { chunks: Float32Array[] } | { encoded: EncodedChunk[] }): Promise<Result> {
    if (this.failure) return Promise.reject(this.failure);
    const id = ++this.last;
    const reply = new Promise<Result>((resolve, reject) => this.waiting.set(id, { resolve, reject }));
    // Quem pediu só espera a resposta mais tarde: sem isto, uma falha antes disso derrubaria o processo.
    reply.catch(() => {});
    this.worker.postMessage({ id, ...request });
    return reply;
  }
}

async function runTextThread(port: NonNullable<typeof parentPort>): Promise<void> {
  const models = workerData as { mel: string; decoderJoint: string; tokens: string; threads: number };
  const text = ParakeetText.open(models, models.threads);
  text.catch(() => {});
  let previous = Promise.resolve();
  port.on('message', (request: TextRequest) => {
    previous = previous.then(async () => {
      try {
        const opened = await text;
        const result = 'chunks' in request ? await opened.listen(request.chunks) : await opened.write(request.encoded);
        port.postMessage({ id: request.id, result } satisfies TextReply);
      } catch (error) {
        port.postMessage({ id: request.id, error: messageOf(error) } satisfies TextReply);
      }
    });
  });
}

let engine: { text: TextThread; encoder: Promise<ParakeetEncoder> } | undefined;

async function openEncoder(path: string): Promise<ParakeetEncoder> {
  const encoder = await ParakeetEncoder.open(path);
  const pattern: MelBatch = {
    chunks: ENCODER_BATCH,
    values: checkPattern(ENCODER_BATCH, MEL_BANDS, ENCODER_FRAMES),
    lengths: new BigInt64Array(ENCODER_BATCH).fill(BigInt(ENCODER_FRAMES)),
  };
  // A primeira passada também compila o que falta na placa: só a segunda, se precisar, mede a velocidade.
  let elapsed = Infinity;
  for (let attempt = 0; attempt < 2 && elapsed > MAX_BATCH_MS; attempt++) {
    const started = performance.now();
    const rows = await encoder.encode(pattern);
    elapsed = performance.now() - started;
    if (attempt === 0) rows.forEach(assertEncoded);
  }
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
  for (let i = 0; i < chunks.length; i += ENCODER_BATCH) batches.push(text.listen(chunks.slice(i, i + ENCODER_BATCH).map((c) => c.samples)));

  const encoder = await engine.encoder;
  const written: Promise<TokenResult[]>[] = [];
  let encoded: EncodedChunk[] = [];
  for (const [i, batch] of batches.entries()) {
    encoded.push(...(await encoder.encode(await batch)));
    if ((i + 1) % DECODE_BATCHES === 0 || i === batches.length - 1) {
      written.push(text.write(encoded));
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
  engine = { text: TextThread.start(job), encoder };
  return { words: [] };
}

if (isMainThread) {
  process.parentPort.on('message', ({ data }: { data: GpuParakeetJob }) => {
    handle(data)
      .then((done) => process.parentPort.postMessage({ done }))
      .catch((error: unknown) => process.parentPort.postMessage({ error: messageOf(error) }));
  });
} else if (parentPort) {
  void runTextThread(parentPort);
}
