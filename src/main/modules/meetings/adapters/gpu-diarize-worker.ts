// Processo da separação de falantes na placa de vídeo (utilityProcess, ADR-0039). A segmentação é
// pequena e abre em 0,1 s na CPU, contra 5 s na placa: fica na CPU, dividida entre threads. O embedding
// de voz, que é quase todo o tempo, vai para a placa.
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import { SAMPLE_RATE } from '../../../../shared/contracts';
import { assembleTurns, localVoices, strongestClasses, WINDOW_SAMPLES, windowStarts, type SampleRange, type Segmentation } from '../domain/diarize-windows';
import { refineSpeakers, voiceSpan } from '../domain/refine-speakers';
import { speakerCentroids } from '../domain/speaker-centroids';
import { unpackTurns, type Diarization, type PackedSpan, type SpeakerTurn } from '../domain/speakers';
import { framesOf, VOICE_BANDS, voiceSpectrogram, writeVoiceFeatures, type Spectrogram } from '../domain/voice-features';
import { assertSameResult, checkPattern } from './gpu-self-check';
import { VOICE_BATCHES } from './gpu-batches';
import { onCpu, onGpu } from './onnx-options';
import { readPacked } from './read-packed';

export type GpuDiarizeJob =
  | { kind: 'abrir'; segmentation: string; shortVoices: string; longVoices: string; originalVoices: string; threads: number }
  | { kind: 'separar'; wavPath: string; packed: PackedSpan[]; numClusters: number; threshold: number };

/**
 * Uma janela a cada 2 s, contra 1 s do sherpa-onnx: metade das contas. Nas 15 trilhas do bench de
 * áudio o DER ficou em 11,79%, contra 13,35% com 1 s (3 s: 13,02%; 5 s: 16,49%).
 */
const HOP_SAMPLES = 2 * SAMPLE_RATE;
const WINDOWS_PER_RUN = 4;
const EMBEDDING_SIZE = 192;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const msToSamples = (ms: number) => Math.round((ms * SAMPLE_RATE) / 1000);

// ---------------------------------------------------------------- segmentação, dividida entre threads

interface SegmentRequest {
  samples: Float32Array<SharedArrayBuffer>;
  starts: number[];
}
type SegmentReply = { frames: number; classes: Uint8Array } | { error: string };

async function runSegmentThread(port: NonNullable<typeof parentPort>): Promise<void> {
  const opened = InferenceSession.create(workerData as string, onCpu(1));
  opened.catch(() => {});
  port.on('message', (request: SegmentRequest) => {
    void opened
      .then((session) => segment(session, request))
      .then((reply) => port.postMessage(reply satisfies SegmentReply))
      .catch((error: unknown) => port.postMessage({ error: messageOf(error) } satisfies SegmentReply));
  });
}

async function segment(session: InferenceSession, { samples, starts }: SegmentRequest): Promise<SegmentReply> {
  const parts: Uint8Array[] = [];
  let frames = 0;
  for (let i = 0; i < starts.length; i += WINDOWS_PER_RUN) {
    const group = starts.slice(i, i + WINDOWS_PER_RUN);
    const input = new Float32Array(group.length * WINDOW_SAMPLES);
    group.forEach((start, row) => input.set(samples.subarray(start, start + WINDOW_SAMPLES), row * WINDOW_SAMPLES));
    const output = (await session.run({ x: new Tensor('float32', input, [group.length, 1, WINDOW_SAMPLES]) }))['y']!;
    frames = output.dims[1]!;
    parts.push(strongestClasses(output.data as Float32Array));
  }
  return { frames, classes: Buffer.concat(parts) };
}

function ask(worker: Worker, request: SegmentRequest): Promise<Exclude<SegmentReply, { error: string }>> {
  return new Promise((resolve, reject) => {
    const onExit = () => reject(new Error('Uma thread da segmentação parou.'));
    worker.once('exit', onExit);
    worker.once('error', reject);
    worker.once('message', (reply: SegmentReply) => {
      worker.removeListener('exit', onExit);
      worker.removeListener('error', reject);
      if ('error' in reply) reject(new Error(reply.error));
      else resolve(reply);
    });
    worker.postMessage(request);
  });
}

async function segmentAll(workers: readonly Worker[], samples: Float32Array<SharedArrayBuffer>, starts: number[]): Promise<Segmentation> {
  const share = Math.ceil(starts.length / workers.length);
  const shares = workers.map((_, i) => starts.slice(i * share, (i + 1) * share)).filter((list) => list.length);
  const replies = await Promise.all(shares.map((list, i) => ask(workers[i]!, { samples, starts: list })));
  return { windows: starts.length, frames: replies[0]!.frames, classes: Buffer.concat(replies.map((reply) => reply.classes)) };
}

// ---------------------------------------------------------------- vozes, na placa

interface VoiceModel {
  rows: number;
  frames: number;
  session: InferenceSession;
}

interface Engine {
  workers: Worker[];
  short: VoiceModel;
  /** Só abre se houver uma fala de mais de 10 s. */
  long: () => Promise<VoiceModel>;
}

let engine: Engine | undefined;

async function open(job: Extract<GpuDiarizeJob, { kind: 'abrir' }>): Promise<void> {
  const workers = Array.from({ length: job.threads }, () => {
    const worker = new Worker(__filename, { workerData: job.segmentation });
    // Sem ouvinte, um erro da thread derrubaria o processo antes de alguém pedir a segmentação.
    worker.on('error', () => {});
    return worker;
  });
  const short: VoiceModel = { ...VOICE_BATCHES.short, session: await InferenceSession.create(job.shortVoices, onGpu) };
  await checkVoices(short, job.originalVoices);
  let long: Promise<VoiceModel> | undefined;
  engine = {
    workers,
    short,
    long: () => (long ??= InferenceSession.create(job.longVoices, onGpu).then((session) => ({ ...VOICE_BATCHES.long, session }))),
  };
}

/** A mesma voz curta, no lote da placa e sozinha no modelo original da CPU. */
async function checkVoices(model: VoiceModel, original: string): Promise<void> {
  const length = 200;
  const alone = checkPattern(1, VOICE_BANDS, length);
  const batch = new Float32Array(model.rows * VOICE_BANDS * model.frames);
  for (let line = 0; line < model.rows * VOICE_BANDS; line++) {
    const from = (line % VOICE_BANDS) * length;
    batch.set(alone.subarray(from, from + length), line * model.frames);
  }
  const lengths = new BigInt64Array(model.rows).fill(BigInt(length));
  const onCard = await runVoices(model, batch, lengths);
  const reference = await InferenceSession.create(original, onCpu(1));
  const expected = await runVoices({ rows: 1, frames: length, session: reference }, alone, BigInt64Array.of(BigInt(length)));
  await reference.release();
  for (let row = 0; row < model.rows; row++) assertSameResult('TitaNet', onCard.subarray(row * EMBEDDING_SIZE, (row + 1) * EMBEDDING_SIZE), expected);
}

async function runVoices(model: VoiceModel, features: Float32Array, lengths: BigInt64Array): Promise<Float32Array> {
  const output = await model.session.run({
    audio_signal: new Tensor('float32', features, [model.rows, VOICE_BANDS, model.frames]),
    length: new Tensor('int64', lengths, [model.rows]),
  });
  return output['embs']!.data as Float32Array;
}

/** O embedding normalizado de cada voz, ou null quando ela é curta demais para o modelo. */
async function embed({ short, long }: Engine, spectrogram: Spectrogram, voices: readonly SampleRange[][]): Promise<(number[] | null)[]> {
  // Mais de 30 s da mesma voz não mudam o embedding, e o lote precisa de um tamanho fixo.
  const frames = voices.map((ranges) => framesOf(spectrogram, ranges).slice(0, VOICE_BATCHES.long.frames));
  const out: (number[] | null)[] = voices.map(() => null);
  const heard = frames.flatMap((list, voice) => (list.length ? [voice] : []));
  const brief = heard.filter((voice) => frames[voice]!.length <= short.frames);
  const lengthy = heard.filter((voice) => frames[voice]!.length > short.frames);
  await embedGroup(short, spectrogram, frames, brief, out);
  if (lengthy.length) await embedGroup(await long(), spectrogram, frames, lengthy, out);
  return out;
}

async function embedGroup(model: VoiceModel, spectrogram: Spectrogram, frames: readonly number[][], voices: readonly number[], out: (number[] | null)[]): Promise<void> {
  for (let i = 0; i < voices.length; i += model.rows) {
    const group = voices.slice(i, i + model.rows);
    const features = new Float32Array(model.rows * VOICE_BANDS * model.frames);
    // Uma linha sem voz leva um pouco de silêncio: comprimento zero daria divisão por zero no modelo.
    const lengths = new BigInt64Array(model.rows).fill(16n);
    group.forEach((voice, row) => {
      lengths[row] = BigInt(frames[voice]!.length);
      writeVoiceFeatures(spectrogram, frames[voice]!, features, row * VOICE_BANDS * model.frames, model.frames);
    });
    const vectors = await runVoices(model, features, lengths);
    group.forEach((voice, row) => {
      out[voice] = normalized(vectors.subarray(row * EMBEDDING_SIZE, (row + 1) * EMBEDDING_SIZE));
    });
  }
}

function normalized(vector: Float32Array): number[] | null {
  const norm = Math.hypot(...vector);
  return Number.isFinite(norm) && norm > 0 ? Array.from(vector, (v) => v / norm) : null;
}

// ---------------------------------------------------------------- a separação inteira

async function separate(job: Extract<GpuDiarizeJob, { kind: 'separar' }>): Promise<Diarization> {
  if (!engine) throw new Error('A separação na placa não foi aberta.');
  const read = await readPacked(job.wavPath, job.packed);
  if (read.length === 0) return { turns: [], centroids: {} };
  // As threads da segmentação leem a mesma memória: copiar para cada uma custaria 4 MB por minuto.
  const samples = new Float32Array(new SharedArrayBuffer(read.byteLength));
  samples.set(read);

  const starts = windowStarts(samples.length, HOP_SAMPLES);
  const segmenting = segmentAll(engine.workers, samples, starts);
  const spectrogram = voiceSpectrogram(samples);
  const segmentation = await segmenting;
  const voices = localVoices(segmentation, HOP_SAMPLES);
  const embeddings = await embed(engine, spectrogram, voices.map((voice) => voice.ranges));
  const clusters = { count: job.numClusters, threshold: job.threshold };
  const packedTurns: SpeakerTurn[] = assembleTurns(segmentation, voices, embeddings, { samples: samples.length, hop: HOP_SAMPLES }, clusters).map((turn) => ({
    speaker: turn.speaker,
    startMs: Math.round(turn.start * 1000),
    endMs: Math.round(turn.end * 1000),
  }));

  const wholeTurns = packedTurns.map((turn): SampleRange[] => {
    const span = voiceSpan(turn);
    return [[msToSamples(span.startMs), msToSamples(span.endMs)]];
  });
  const turnVoices = await embed(engine, spectrogram, wholeTurns);
  const refined = refineSpeakers(packedTurns.map((turn, i) => ({ ...turn, voice: turnVoices[i]! })), job.numClusters > 0);
  const turns = refined.map(({ speaker, startMs, endMs }) => ({ speaker, startMs, endMs }));
  return { turns: unpackTurns(turns, job.packed), centroids: speakerCentroids(refined) };
}

async function handle(job: GpuDiarizeJob): Promise<Diarization> {
  if (job.kind === 'separar') return separate(job);
  await open(job);
  return { turns: [], centroids: {} };
}

if (isMainThread) {
  process.parentPort.on('message', ({ data }: { data: GpuDiarizeJob }) => {
    handle(data)
      .then((done) => process.parentPort.postMessage({ done }))
      .catch((error: unknown) => process.parentPort.postMessage({ error: messageOf(error) }));
  });
} else if (parentPort) {
  void runSegmentThread(parentPort);
}
