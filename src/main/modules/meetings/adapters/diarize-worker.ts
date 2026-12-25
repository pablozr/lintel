// Processo da diarização (utilityProcess, ADR-0015). O sherpa-onnx é um addon nativo: se ele
// cair, cai só este processo, e o main começa outro. Recebe um job, manda o resultado e o main
// encerra o processo.
import { OfflineSpeakerDiarization, OfflineSpeechDenoiser, SpeakerEmbeddingExtractor } from 'sherpa-onnx-node';
import { SAMPLE_RATE } from '../../../../shared/contracts';
import { refineSpeakers, voiceSpan, type VoicedTurn } from '../domain/refine-speakers';
import { meanVector, unpackTurns, type Diarization, type PackedSpan, type SpeakerTurn } from '../domain/speakers';
import { FsMeetingFiles } from './fs-meeting-files';

export interface DiarizeJob {
  wavPath: string;
  /** Os trechos de fala colados, com o silêncio do VAD de fora. */
  packed: PackedSpan[];
  /** Quantas pessoas falam, ou -1 para o limiar decidir. */
  numClusters: number;
  threshold: number;
  segmentationModel: string;
  embeddingModel: string;
  /** O GTCRN, quando a redução de ruído está ligada; null, sem ela. */
  denoiseModel: string | null;
  threads: number;
}

export type DiarizeMessage = { done: Diarization } | { error: string };

/** Por falante, os turnos mais longos bastam para o centroide; uma hora de reunião tem centenas. */
const TURNS_PER_CENTROID = 30;
/** Um turno curto demais dá um embedding ruim. */
const MIN_TURN_MS = 1_000;

const msToSamples = (ms: number) => Math.round((ms * SAMPLE_RATE) / 1000);

async function readPacked(job: DiarizeJob): Promise<Float32Array> {
  const last = job.packed[job.packed.length - 1];
  const total = last ? msToSamples(last.packedMs + last.lengthMs) : 0;
  const samples = new Float32Array(total);
  const files = new FsMeetingFiles();
  for (const span of job.packed) {
    const pcm = await files.readSamples(job.wavPath, msToSamples(span.lengthMs), msToSamples(span.sourceMs));
    const at = msToSamples(span.packedMs);
    for (let i = 0; i < pcm.length && at + i < total; i++) samples[at + i] = pcm[i]! / 32768;
  }
  return samples;
}

function normalize(vector: Float32Array): number[] {
  const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0)) || 1;
  return Array.from(vector, (v) => v / norm);
}

/** O embedding da fala inteira de cada turno (até o limite do modelo), para a segunda passada e para os centroides. */
function withVoices(samples: Float32Array, turns: readonly SpeakerTurn[], job: DiarizeJob): VoicedTurn[] {
  const extractor = new SpeakerEmbeddingExtractor({ model: job.embeddingModel, numThreads: job.threads });
  return turns.map((turn) => {
    const span = voiceSpan(turn);
    const stream = extractor.createStream();
    stream.acceptWaveform({ sampleRate: SAMPLE_RATE, samples: samples.slice(msToSamples(span.startMs), msToSamples(span.endMs)) });
    stream.inputFinished();
    return { ...turn, voice: extractor.isReady(stream) ? normalize(extractor.compute(stream, false)) : null };
  });
}

/** A média dos embeddings normalizados dos turnos mais longos de cada falante. */
function centroids(turns: readonly VoicedTurn[]): Record<number, number[]> {
  const bySpeaker = new Map<number, VoicedTurn[]>();
  for (const turn of turns) bySpeaker.set(turn.speaker, [...(bySpeaker.get(turn.speaker) ?? []), turn]);
  const out: Record<number, number[]> = {};
  for (const [speaker, list] of bySpeaker) {
    const longest = [...list].sort((a, b) => b.endMs - b.startMs - (a.endMs - a.startMs)).slice(0, TURNS_PER_CENTROID);
    const usable = longest.filter((t) => t.endMs - t.startMs >= MIN_TURN_MS);
    const embeddings = (usable.length ? usable : longest.slice(0, 1)).flatMap((turn) => (turn.voice ? [turn.voice] : []));
    if (embeddings.length) out[speaker] = meanVector(embeddings);
  }
  return out;
}

/** O GTCRN trabalha em 16 kHz, a mesma taxa das trilhas: a saída tem o mesmo tamanho e o relógio não muda. */
function denoised(samples: Float32Array, model: string, threads: number): Float32Array {
  const denoiser = new OfflineSpeechDenoiser({ model: { gtcrn: { model }, numThreads: threads } });
  const out = denoiser.run({ samples, sampleRate: SAMPLE_RATE, enableExternalBuffer: false });
  if (out.sampleRate !== SAMPLE_RATE || out.samples.length !== samples.length) return samples;
  return out.samples;
}

async function diarize(job: DiarizeJob): Promise<Diarization> {
  const read = await readPacked(job);
  const samples = job.denoiseModel && read.length ? denoised(read, job.denoiseModel, job.threads) : read;
  if (samples.length === 0) return { turns: [], centroids: {} };
  const engine = new OfflineSpeakerDiarization({
    segmentation: { pyannote: { model: job.segmentationModel }, numThreads: job.threads },
    embedding: { model: job.embeddingModel, numThreads: job.threads },
    clustering: { numClusters: job.numClusters, threshold: job.threshold },
    minDurationOn: 0.3,
    minDurationOff: 0.5,
  });
  // Os turnos no áudio colado: os centroides saem dele, antes de voltar para o relógio da trilha.
  const packedTurns: SpeakerTurn[] = engine
    .process(samples)
    .map((s) => ({ speaker: s.speaker, startMs: Math.round(s.start * 1000), endMs: Math.round(s.end * 1000) }));
  const refined = refineSpeakers(withVoices(samples, packedTurns, job), job.numClusters > 0);
  const turns = refined.map(({ speaker, startMs, endMs }) => ({ speaker, startMs, endMs }));
  return { turns: unpackTurns(turns, job.packed), centroids: centroids(refined) };
}

process.parentPort.once('message', ({ data }: { data: DiarizeJob }) => {
  diarize(data)
    .then((done) => process.parentPort.postMessage({ done } satisfies DiarizeMessage))
    .catch((error: unknown) =>
      process.parentPort.postMessage({ error: error instanceof Error ? error.message : String(error) } satisfies DiarizeMessage),
    );
});
