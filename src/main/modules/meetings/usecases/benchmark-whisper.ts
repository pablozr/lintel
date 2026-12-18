import type { WhisperBenchmark } from '../../../../shared/contracts';
import { chooseModel, OTHER_MODELS, realTimeFactor } from '../domain/benchmark';
import type { TranscriptWindow } from '../domain/transcript';
import type { Transcriber } from '../ports';

export interface BenchmarkInput {
  wavPath: string;
  /** O bloco de fala medido, de `benchmarkSample`. */
  sample: TranscriptWindow;
  /** Mede também o turbo e o medium, para comparar (o `npm run bench:whisper -- --todos`). */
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
 * Mede a máquina: o small, que decide se o ao vivo liga (ADR-0009). A passada final é sempre do
 * Parakeet (ADR-0026). Baixa o modelo antes de medir, se faltar.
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
  if (input.all) for (const model of OTHER_MODELS) await measure(model);
  return chooseModel(rtf, input.now);
}
