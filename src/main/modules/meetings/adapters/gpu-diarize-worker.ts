// Processo da separação de falantes na placa de vídeo (utilityProcess, ADR-0039). A segmentação é
// pequena e abre em 0,1 s na CPU, contra 5 s na placa: fica na CPU, dividida entre threads. O embedding
// de voz, que é quase todo o tempo, vai para a placa.
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import { SAMPLE_RATE } from '../../../../shared/contracts';
import { assembleTurns, localVoices, strongestClasses, WINDOW_SAMPLES, windowStarts, type LocalVoice, type SampleRange, type Segmentation } from '../domain/diarize-windows';
import { refineSpeakers, voiceSpan } from '../domain/refine-speakers';
import { speakerCentroids } from '../domain/speaker-centroids';
import { unpackTurns, type Diarization, type PackedSpan, type SpeakerTurn } from '../domain/speakers';
import { framesOf, VOICE_BANDS, voiceFrames, writeSpectrogram, writeVoiceFeatures, type Spectrogram } from '../domain/voice-features';
import { assertSameResult, checkPattern } from './gpu-self-check';
import { VOICE_BATCHES } from './gpu-batches';
import { onCpu, onGpu } from './onnx-options';
import { readPacked } from './read-packed';
import { answerLane, messageOf, WorkerLane } from './worker-lane';

export type GpuDiarizeJob =
  | { kind: 'abrir'; segmentation: string; voices: string[]; originalVoices: string; threads: number }
  | { kind: 'testar'; voices: string; batch: { rows: number; frames: number }; originalVoices: string }
  | { kind: 'separar'; wavPath: string; packed: PackedSpan[]; numClusters: number; threshold: number };

/**
 * Uma janela a cada 2 s, contra 1 s do sherpa-onnx: metade das contas. Nas 15 trilhas do bench de
 * áudio o DER ficou em 11,79%, contra 13,35% com 1 s (3 s: 13,02%; 5 s: 16,49%).
 */
const HOP_SAMPLES = 2 * SAMPLE_RATE;
const EMBEDDING_SIZE = 192;
const TEST_RUNS = 3;

const msToSamples = (ms: number) => Math.round((ms * SAMPLE_RATE) / 1000);

// ---------------------------------------------------------------- segmentação, dividida entre threads

interface SegmentRequest {
  samples: Float32Array<SharedArrayBuffer>;
  /** Onde a janela começa. */
  start: number;
}
interface SpectrogramRequest {
  samples: Float32Array<SharedArrayBuffer>;
  bands: Float32Array<SharedArrayBuffer>;
  from: number;
  to: number;
}
type SegmentedWindow = Omit<Segmentation, 'windows'>;

async function openSegmentation(path: string) {
  const session = await InferenceSession.create(path, onCpu(1));
  return async (request: SegmentRequest | SpectrogramRequest): Promise<SegmentedWindow | undefined> => {
    if ('bands' in request) {
      writeSpectrogram(request.samples, request.bands, request.from, request.to);
      return undefined;
    }
    const { samples, start } = request;
    const input = new Float32Array(WINDOW_SAMPLES);
    input.set(samples.subarray(start, start + WINDOW_SAMPLES));
    const output = (await session.run({ x: new Tensor('float32', input, [1, 1, WINDOW_SAMPLES]) }))['y']!;
    return { frames: output.dims[1]!, classes: strongestClasses(output.data as Float32Array) };
  };
}

/** O espectrograma do áudio inteiro, um pedaço por thread. */
async function sharedSpectrogram(lanes: readonly WorkerLane[], samples: Float32Array<SharedArrayBuffer>): Promise<Spectrogram> {
  const frames = voiceFrames(samples.length);
  const bands = new Float32Array(new SharedArrayBuffer(frames * VOICE_BANDS * Float32Array.BYTES_PER_ELEMENT));
  const share = 2 * Math.ceil(frames / lanes.length / 2);
  await Promise.all(lanes.map((lane, i) => lane.ask({ samples, bands, from: Math.min(frames, i * share), to: Math.min(frames, (i + 1) * share) } satisfies SpectrogramRequest)));
  return { frames, bands };
}

/**
 * As janelas na ordem do áudio, cada uma pronta assim que a sua thread termina. Vão de uma em uma para
 * a placa receber as primeiras vozes logo: em blocos de 4, ela esperava 0,2 s parada.
 */
function segmentWindows(lanes: readonly WorkerLane[], samples: Float32Array<SharedArrayBuffer>, starts: readonly number[]): Promise<SegmentedWindow>[] {
  return starts.map((start, i) => lanes[i % lanes.length]!.ask({ samples, start } satisfies SegmentRequest));
}

// ---------------------------------------------------------------- vozes, na placa

interface VoiceModel {
  rows: number;
  frames: number;
  session: InferenceSession;
}

interface Engine {
  segmenters: WorkerLane[];
  /** Na ordem de `VOICE_BATCHES`. */
  voiceModels: VoiceModel[];
}

let engine: Engine | undefined;

async function open(job: Extract<GpuDiarizeJob, { kind: 'abrir' }>): Promise<void> {
  const segmenters = Array.from({ length: job.threads }, () => new WorkerLane(__filename, job.segmentation, 'segmentação'));
  // Todos abrem já, enquanto o VAD roda: quase toda reunião usa os três tamanhos.
  const voiceModels: VoiceModel[] = [];
  for (const [i, batch] of VOICE_BATCHES.entries()) voiceModels.push({ ...batch, session: await InferenceSession.create(job.voices[i]!, onGpu) });
  await checkVoices(voiceModels, job.originalVoices);
  engine = { segmenters, voiceModels };
}

/** A mesma voz curta, em cada lote da placa e sozinha no modelo original da CPU. */
async function checkVoices(models: readonly VoiceModel[], original: string): Promise<void> {
  const length = 200;
  const alone = checkPattern(1, VOICE_BANDS, length);
  const reference = await InferenceSession.create(original, onCpu(1));
  const expected = await runVoices({ rows: 1, frames: length, session: reference }, alone, BigInt64Array.of(BigInt(length)));
  await reference.release();
  for (const model of models) {
    const batch = new Float32Array(model.rows * VOICE_BANDS * model.frames);
    for (let line = 0; line < model.rows * VOICE_BANDS; line++) {
      const from = (line % VOICE_BANDS) * length;
      batch.set(alone.subarray(from, from + length), line * model.frames);
    }
    const onCard = await runVoices(model, batch, new BigInt64Array(model.rows).fill(BigInt(length)));
    for (let row = 0; row < model.rows; row++) assertSameResult('TitaNet', onCard.subarray(row * EMBEDDING_SIZE, (row + 1) * EMBEDDING_SIZE), expected);
  }
}

/** Mede a placa antes de oferecer a opção: ela precisa acertar a conta e ser rápida. Devolve os ms de um lote. */
async function testCard({ voices, batch, originalVoices }: Extract<GpuDiarizeJob, { kind: 'testar' }>): Promise<number> {
  const model: VoiceModel = { ...batch, session: await InferenceSession.create(voices, onGpu) };
  // A conferência também aquece: a primeira conta prepara a placa e sai mais lenta.
  await checkVoices([model], originalVoices);
  const features = checkPattern(batch.rows, VOICE_BANDS, batch.frames);
  const lengths = new BigInt64Array(batch.rows).fill(BigInt(batch.frames));
  const times: number[] = [];
  for (let run = 0; run < TEST_RUNS; run++) {
    const started = performance.now();
    await runVoices(model, features, lengths);
    times.push(performance.now() - started);
  }
  // A melhor de três: outro programa usando a placa por um instante não a reprova.
  return Math.min(...times);
}

async function runVoices(model: VoiceModel, features: Float32Array, lengths: BigInt64Array): Promise<Float32Array> {
  const output = await model.session.run({
    audio_signal: new Tensor('float32', features, [model.rows, VOICE_BANDS, model.frames]),
    length: new Tensor('int64', lengths, [model.rows]),
  });
  return output['embs']!.data as Float32Array;
}

type Embedding = number[] | null;

/**
 * Recebe vozes aos poucos e manda para a placa cada lote que enche. O embedding de cada uma sai
 * normalizado, ou null quando ela é curta demais para o modelo.
 */
class VoiceQueue {
  private readonly frames: number[][] = [];
  private readonly out: Embedding[] = [];
  private readonly batches: { model: VoiceModel; waiting: number[] }[];

  constructor(
    models: readonly VoiceModel[],
    private readonly spectrogram: Spectrogram,
  ) {
    this.batches = models.map((model) => ({ model, waiting: [] }));
  }

  async add(voices: readonly SampleRange[][]): Promise<void> {
    for (const ranges of voices) {
      // Mais de 30 s da mesma voz não mudam o embedding, e o lote precisa de um tamanho fixo.
      const frames = framesOf(this.spectrogram, ranges).slice(0, this.batches.at(-1)!.model.frames);
      const voice = this.frames.push(frames) - 1;
      this.out.push(null);
      if (frames.length) this.batches.find(({ model }) => frames.length <= model.frames)!.waiting.push(voice);
    }
    await this.run('só os cheios');
  }

  /** Manda também os lotes que não encheram. */
  async finish(): Promise<Embedding[]> {
    await this.run('todos');
    return this.out;
  }

  private async run(which: 'só os cheios' | 'todos'): Promise<void> {
    for (const { model, waiting } of this.batches) {
      const smallest = which === 'todos' ? 1 : model.rows;
      while (waiting.length >= smallest) await embedBatch(model, this.spectrogram, this.frames, waiting.splice(0, model.rows), this.out);
    }
  }
}

async function embedBatch(model: VoiceModel, spectrogram: Spectrogram, frames: readonly number[][], voices: readonly number[], out: Embedding[]): Promise<void> {
  const features = new Float32Array(model.rows * VOICE_BANDS * model.frames);
  // Uma linha sem voz leva um pouco de silêncio: comprimento zero daria divisão por zero no modelo.
  const lengths = new BigInt64Array(model.rows).fill(16n);
  voices.forEach((voice, row) => {
    lengths[row] = BigInt(frames[voice]!.length);
    writeVoiceFeatures(spectrogram, frames[voice]!, features, row * VOICE_BANDS * model.frames, model.frames);
  });
  const vectors = await runVoices(model, features, lengths);
  voices.forEach((voice, row) => {
    out[voice] = normalized(vectors.subarray(row * EMBEDDING_SIZE, (row + 1) * EMBEDDING_SIZE));
  });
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
  const { segmenters, voiceModels } = engine;
  const spectrogramReady = sharedSpectrogram(segmenters, samples);
  // As vozes de cada janela vão para a placa sem esperar as janelas seguintes.
  const segmenting = segmentWindows(segmenters, samples, starts);
  const spectrogram = await spectrogramReady;
  const windowVoices = new VoiceQueue(voiceModels, spectrogram);
  const segmented: SegmentedWindow[] = [];
  const voices: LocalVoice[] = [];
  for (const [i, pending] of segmenting.entries()) {
    const window = await pending;
    const found = localVoices({ ...window, windows: 1 }, HOP_SAMPLES, i);
    segmented.push(window);
    voices.push(...found);
    await windowVoices.add(found.map((voice) => voice.ranges));
  }
  const segmentation: Segmentation = { windows: starts.length, frames: segmented[0]!.frames, classes: Buffer.concat(segmented.map((window) => window.classes)) };
  const embeddings = await windowVoices.finish();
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
  const turnQueue = new VoiceQueue(voiceModels, spectrogram);
  await turnQueue.add(wholeTurns);
  const turnVoices = await turnQueue.finish();
  const refined = refineSpeakers(packedTurns.map((turn, i) => ({ ...turn, voice: turnVoices[i]! })), job.numClusters > 0);
  const turns = refined.map(({ speaker, startMs, endMs }) => ({ speaker, startMs, endMs }));
  return { turns: unpackTurns(turns, job.packed), centroids: speakerCentroids(refined) };
}

async function handle(job: GpuDiarizeJob): Promise<Diarization | number> {
  if (job.kind === 'testar') return testCard(job);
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
  answerLane(parentPort, openSegmentation(workerData as string));
}
