import { randomUUID } from 'node:crypto';
import type { JobState, JobSummary } from '../../../shared/contracts';
import type { Database } from '../db';
import type { JobHandler, JobQueue } from './job-queue';

/** Falhas seguidas até o job ficar `falhou` e esperar o "tentar de novo" (ADR-0021). */
export const MAX_ATTEMPTS = 3;

interface JobRow {
  id: string;
  type: string;
  input: string;
  state: JobState;
  progress: number;
  checkpoint: string | null;
  attempts: number;
  error: string | null;
  updated_at: string;
}

type StopReason = 'pausar' | 'cancelar' | 'descartar';

/**
 * Fila durável no SQLite que roda um job por vez. O estado, o progresso e o
 * checkpoint ficam na tabela `jobs`, então um app fechado no meio retoma de onde parou.
 */
export class SqliteJobQueue implements JobQueue {
  private current: { id: string; controller: AbortController; done: Promise<void> } | null = null;
  private draining: Promise<void> | null = null;
  private stopped = false;

  constructor(
    private readonly db: Database,
    private readonly handlers: Record<string, JobHandler<never, never>>,
  ) {}

  enqueue(type: string, input: unknown): string {
    if (!this.handlers[type]) throw new Error(`Tipo de job desconhecido: ${type}`);
    const id = randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        "INSERT INTO jobs (id, type, input, state, created_at, updated_at) VALUES (?, ?, ?, 'na-fila', ?, ?)",
      )
      .run(id, type, JSON.stringify(input ?? null), now, now);
    this.drain();
    return id;
  }

  list(): JobSummary[] {
    const rows = this.db.prepare('SELECT * FROM jobs ORDER BY created_at DESC').all() as unknown as JobRow[];
    return rows.map(toSummary);
  }

  get(id: string): (JobSummary & { checkpoint: unknown }) | null {
    const row = this.db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as unknown as JobRow | undefined;
    return row ? { ...toSummary(row), checkpoint: row.checkpoint ? JSON.parse(row.checkpoint) : null } : null;
  }

  retry(id: string): void {
    this.db
      .prepare("UPDATE jobs SET state = 'na-fila', attempts = 0, error = NULL, updated_at = ? WHERE id = ? AND state = 'falhou'")
      .run(new Date().toISOString(), id);
    this.drain();
  }

  /** Ao abrir o app: o que estava rodando (o app caiu) ou pausado volta para a fila e roda. */
  resume(): void {
    this.db
      .prepare("UPDATE jobs SET state = 'na-fila', updated_at = ? WHERE state IN ('rodando', 'pausado')")
      .run(new Date().toISOString());
    this.drain();
  }

  hasRunning(): boolean {
    return this.current !== null;
  }

  /** "Continuar depois": o job em andamento fica `pausado` com o checkpoint e retoma ao abrir. */
  pause(): Promise<void> {
    return this.stop('pausar');
  }

  /** "Cancelar": o job em andamento fica `falhou`, com o botão de tentar de novo. */
  cancel(): Promise<void> {
    return this.stop('cancelar');
  }

  /**
   * Cancela um job pelo id, sem parar a fila: na fila, ele sai dela; rodando, o sinal dele
   * é abortado com o motivo `cancelar` e a fila segue para o próximo.
   */
  async cancelJob(id: string): Promise<void> {
    const current = this.current;
    if (current?.id === id) {
      current.controller.abort('cancelar');
      await current.done;
    }
    this.db
      .prepare("UPDATE jobs SET state = 'falhou', error = 'Cancelado.', updated_at = ? WHERE id = ? AND state IN ('na-fila', 'rodando')")
      .run(new Date().toISOString(), id);
  }

  /** Para sem mexer no banco, como se o app tivesse caído. Usado nos testes. */
  discard(): Promise<void> {
    return this.stop('descartar');
  }

  /** Espera a fila esvaziar. Usado nos testes. */
  async idle(): Promise<void> {
    while (this.draining) await this.draining;
  }

  private async stop(reason: StopReason): Promise<void> {
    this.stopped = true;
    const current = this.current;
    if (!current) return;
    current.controller.abort(reason);
    await current.done;
    if (reason === 'pausar') this.setState(current.id, 'pausado');
    if (reason === 'cancelar') this.setState(current.id, 'falhou', 'Cancelado ao fechar o app.');
  }

  private drain(): void {
    if (this.draining || this.stopped || !this.nextQueued()) return;
    const draining = (async () => {
      let next: JobRow | undefined;
      while (!this.stopped && (next = this.nextQueued())) await this.run(next);
    })().finally(() => {
      if (this.draining === draining) this.draining = null;
    });
    this.draining = draining;
  }

  private nextQueued(): JobRow | undefined {
    return this.db
      .prepare("SELECT * FROM jobs WHERE state = 'na-fila' ORDER BY created_at LIMIT 1")
      .get() as unknown as JobRow | undefined;
  }

  private async run(row: JobRow): Promise<void> {
    const handler = this.handlers[row.type] as JobHandler<unknown, unknown> | undefined;
    if (!handler) {
      this.setState(row.id, 'falhou', `Tipo de job desconhecido: ${row.type}`);
      return;
    }
    const controller = new AbortController();
    let checkpoint: unknown = row.checkpoint ? JSON.parse(row.checkpoint) : null;
    const save = this.db.prepare('UPDATE jobs SET checkpoint = ?, progress = ?, updated_at = ? WHERE id = ?');
    this.setState(row.id, 'rodando');

    const done = handler(JSON.parse(row.input), {
      get checkpoint() {
        return checkpoint;
      },
      save: (next, progress) => {
        if (controller.signal.aborted) return;
        checkpoint = next;
        save.run(JSON.stringify(next), Math.min(1, Math.max(0, progress)), new Date().toISOString(), row.id);
      },
      signal: controller.signal,
    }).then(
      () => {
        if (!controller.signal.aborted)
          this.db
            .prepare("UPDATE jobs SET state = 'pronto', progress = 1, attempts = 0, error = NULL, updated_at = ? WHERE id = ?")
            .run(new Date().toISOString(), row.id);
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const attempts = row.attempts + 1;
        const message = error instanceof Error ? error.message : String(error);
        this.db
          .prepare('UPDATE jobs SET state = ?, attempts = ?, error = ?, updated_at = ? WHERE id = ?')
          .run(attempts >= MAX_ATTEMPTS ? 'falhou' : 'na-fila', attempts, message, new Date().toISOString(), row.id);
      },
    );
    this.current = { id: row.id, controller, done };
    await done;
    this.current = null;
  }

  private setState(id: string, state: JobState, error: string | null = null): void {
    this.db
      .prepare('UPDATE jobs SET state = ?, error = ?, updated_at = ? WHERE id = ?')
      .run(state, error, new Date().toISOString(), id);
  }
}

function toSummary(row: JobRow): JobSummary {
  return {
    id: row.id,
    type: row.type,
    state: row.state,
    progress: row.progress,
    error: row.error,
    updatedAt: row.updated_at,
  };
}
