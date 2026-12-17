import type { JobSummary } from '../../../shared/contracts';

export interface JobContext<Checkpoint> {
  /** O último checkpoint salvo, ou null se o job está começando. */
  readonly checkpoint: Checkpoint | null;
  /** Grava o ponto de retomada e o progresso (0 a 1). Chame depois de cada passo terminado. */
  save(checkpoint: Checkpoint, progress: number): void;
  /** Abortado quando o app pausa ou cancela o job. */
  readonly signal: AbortSignal;
}

/**
 * Executa um tipo de job. Precisa ser idempotente a partir do checkpoint:
 * refazer o passo seguinte ao checkpoint não pode duplicar nada (ADR-0021).
 */
export type JobHandler<Input = unknown, Checkpoint = unknown> = (
  input: Input,
  ctx: JobContext<Checkpoint>,
) => Promise<void>;

/** A fila que os casos de uso enxergam (ADR-0021). Só o adapter conhece o SQLite. */
export interface JobQueue {
  enqueue(type: string, input: unknown): string;
  list(): JobSummary[];
  retry(id: string): void;
}
