import type { WhisperBenchmark } from '../../../../shared/contracts';
import { chooseModel, MODELS_BY_QUALITY, nextToMeasure, realTimeFactor } from '../domain/benchmark';
import type { TranscriptWindow } from '../domain/transcript';
import type { Transcriber } from '../ports';

export interface BenchmarkInput {
  wavPath: string;
  /** O bloco de fala medido, de `benchmarkSample`. */
  sample: TranscriptWindow;
  /** Mede os três modelos em vez de parar no que decide (o `npm run bench:whisper -- --todos`). */
  all?: boolean;
  now: string;
}

export interface BenchmarkProgress {
  signal: AbortSignal;
  /** O download de um modelo que ainda não está na máquina, de 0 a 1. */
  onDownload(model: string, fraction: number): void;
  onMeasure?(model: string): void;
}

/**
 * Mede a máquina (ADR-0009): o small sempre, porque é o do ao vivo e o de reserva; o turbo e o
 * medium só quando as medidas anteriores indicam que eles cabem. Baixa o modelo antes de medir, se faltar.
 */
export async function benchmarkWhisper(
  deps: { transcriber: Transcriber },
  input: BenchmarkInput,
  progress: BenchmarkProgress,
): Promise<WhisperBenchmark> {
  const rtf: Record<string, number> = {};
  const measure = async (model: string) => {
    await deps.transcriber.prepare(model, (fraction) => progress.onDownload(model, fraction), progress.signal);
    progress.onMeasure?.(model);
    rtf[model] = realTimeFactor(await deps.transcriber.measure(input.wavPath, input.sample, model, progress.signal));
  };
  await measure('small');
  if (input.all) for (const model of MODELS_BY_QUALITY.filter((m) => m !== 'small')) await measure(model);
  for (let next = nextToMeasure(rtf); next; next = nextToMeasure(rtf)) await measure(next);
  return chooseModel(rtf, input.now);
}
