import type { WhisperBenchmark } from '../../../../shared/contracts';
import type { TranscriptWindow } from './transcript';

/**
 * O Whisper sempre codifica blocos de 30 s: uma amostra menor custa o bloco inteiro. Por isso o
 * benchmark mede um bloco do small e divide por 30 s, que é o que uma reunião com fala contínua paga.
 */
export const BENCHMARK_MS = 30_000;
/** Com menos fala que isso numa janela, a medida não vale: a reunião usa o small e mede na próxima. */
const MIN_SAMPLE_MS = 15_000;

/** A passada final é sempre do Parakeet (ADR-0026): o benchmark só decide o ao vivo. */
export const FINAL_MODEL = 'parakeet';
/**
 * O ao vivo roda o small em pedaços de 5 a 10 s enquanto o Teams usa a CPU. Abaixo disso, um
 * pedaço de 8 s sai em pouco mais de 1 s.
 */
const LIVE_MAX_RTF = 0.15;
/**
 * O que o `npm run bench:whisper -- --todos` mede além do small, para comparar. O Parakeet roda
 * num utilityProcess, fora do alcance do script: ele se mede com o `bench-pipeline`.
 */
export const OTHER_MODELS = ['turbo', 'medium'] as const;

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

/** A passada final fica com o Parakeet; o ao vivo liga só numa máquina em que o small folga. */
export function chooseModel(rtf: Record<string, number>, measuredAt: string): WhisperBenchmark {
  return { model: FINAL_MODEL, live: rtf['small'] !== undefined && rtf['small'] <= LIVE_MAX_RTF, rtf, measuredAt };
}
