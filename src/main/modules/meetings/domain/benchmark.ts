import type { WhisperBenchmark } from '../../../../shared/contracts';
import type { TranscriptWindow } from './transcript';

/**
 * O Whisper sempre codifica blocos de 30 s: uma amostra menor custa o bloco inteiro. Por isso o
 * benchmark mede um bloco e divide por 30 s, que é o que uma reunião com fala contínua paga.
 */
export const BENCHMARK_MS = 30_000;
/** Com menos fala que isso numa janela, a medida não vale: a reunião usa o small e mede na próxima. */
const MIN_SAMPLE_MS = 15_000;

/**
 * A fase pede 1 h de áudio em até 1 h 30. Com fator 1, uma hora de fala leva uma hora; o que
 * sobra cobre a carga do modelo, o VAD e as duas trilhas falando ao mesmo tempo.
 */
export const FINAL_MAX_RTF = 1;
/**
 * O ao vivo roda o small em pedaços de 5 a 10 s enquanto o Teams usa a CPU. Abaixo disso, um
 * pedaço de 8 s sai em pouco mais de 1 s.
 */
const LIVE_MAX_RTF = 0.15;
/** Em CPU o turbo custa umas 3 vezes o small (medido no encoder: 19,7 s contra 4,1 s por bloco). */
const TURBO_OVER_SMALL = 3;
/**
 * Folga para medir o próximo modelo mesmo que a estimativa passe um pouco do limite: a proporção
 * muda de um processador para outro. O medium custou de 0,65 a 1 vez o turbo, por isso só vale
 * medi-lo quando o turbo passou do limite por pouco.
 */
const TRY_MARGIN = 1.5;
/** Os modelos da passada final, do melhor para o mais leve (ADR-0009). */
export const MODELS_BY_QUALITY = ['turbo', 'medium', 'small'] as const;

/** Um bloco de até 30 s da janela com mais fala, ou null se nenhuma tem fala bastante. */
export function benchmarkSample(windows: readonly TranscriptWindow[]): TranscriptWindow | null {
  let best: TranscriptWindow | null = null;
  for (const window of windows)
    if (!best || window.endMs - window.startMs > best.endMs - best.startMs) best = window;
  if (!best || best.endMs - best.startMs < MIN_SAMPLE_MS) return null;
  return { ...best, endMs: Math.min(best.endMs, best.startMs + BENCHMARK_MS) };
}

export function realTimeFactor(computeMs: number): number {
  return Math.round((computeMs / BENCHMARK_MS) * 1000) / 1000;
}

/**
 * O próximo modelo a medir, ou null quando a escolha já está feita. O turbo vem primeiro porque
 * erra menos; o medium é o degrau para a máquina em que o turbo quase coube.
 */
export function nextToMeasure(rtf: Record<string, number>): 'turbo' | 'medium' | null {
  const { small, turbo, medium } = rtf;
  if (small === undefined) return null;
  if (turbo === undefined) return small * TURBO_OVER_SMALL <= FINAL_MAX_RTF * TRY_MARGIN ? 'turbo' : null;
  if (medium === undefined && turbo > FINAL_MAX_RTF && turbo <= FINAL_MAX_RTF * TRY_MARGIN) return 'medium';
  return null;
}

/** O melhor modelo medido que cabe no tempo; o small quando nenhum cabe, porque é o mais leve. */
export function chooseModel(rtf: Record<string, number>, measuredAt: string): WhisperBenchmark {
  const model = MODELS_BY_QUALITY.find((m) => rtf[m] !== undefined && rtf[m] <= FINAL_MAX_RTF) ?? 'small';
  return { model, live: rtf['small'] !== undefined && rtf['small'] <= LIVE_MAX_RTF, rtf, measuredAt };
}
