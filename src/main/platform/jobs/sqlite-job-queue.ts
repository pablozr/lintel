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

type SummaryRow = Omit<JobRow, 'input' | 'checkpoint' | 'attempts'>;
type StatusRow = Pick<JobRow, 'id' | 'state' | 'progress' | 'error' | 'checkpoint'>;

type StopReason = 'pausar' | 'cancelar' | 'descartar';

/**
 * Fila durável no SQLite que roda um job por vez. O estado, o progresso e o
 * checkpoint ficam na tabela `jobs`, então um app fechado no meio retoma de onde parou.
 */
export class SqliteJobQueue implements JobQueue {
  private current: { id: string; stage: () => string | null; controller: AbortController; done: Promise<void> } | null = null;
  private draining: Promise<void> | null = null;
  private stopped = false;
  /**
   * Cada fila só pega os tipos que ela sabe rodar. Assim a transcrição tem a fila dela no mesmo
   * banco e não espera a execução de um agente terminar, nem o contrário.
   */
  private readonly types: string;

  constructor(
    private readonly db: Database,
    private readonly handlers: Record<string, JobHandler<never, never>>,
  ) {
    this.handlers = Object.freeze({ ...handlers });
    this.types = Object.keys(this.handlers)
      .map((type) => `'${type.replace(/'/g, "''")}'`)
      .join(', ');
  }

  enqueue(type: string, input: unknown): string {
    if (!Object.hasOwn(this.handlers, type)) throw new Error(`Tipo de job desconhecido: ${type}`);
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
    const rows = this.db
      .prepare('SELECT id, type, state, progress, error, updated_at FROM jobs ORDER BY created_at DESC')
      .all() as unknown as SummaryRow[];
    return rows.map(toSummary);
  }

  get(id: string): (JobSummary & { checkpoint: unknown }) | null {
    const row = this.db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as unknown as JobRow | undefined;
    return row ? { ...toSummary(row), checkpoint: row.checkpoint ? JSON.parse(row.checkpoint) : null } : null;
  }

  /** O job mais recente do tipo cujo input tem esses campos de texto, como `{ meetingId }`. */
  latest(type: string, match: Record<string, string>): (JobSummary & { checkpoint: unknown }) | null {
    const id = this.latestId(type, match);
    return id === null ? null : this.get(id);
  }

  /** Só o job rodando precisa do checkpoint para exibir a etapa atual. */
  latestStatus(type: string, match: Record<string, string>, detail: 'full' | 'stage' = 'full') {
    const id = this.latestId(type, match);
    if (id === null) return null;
    // A transcrição guarda todas as palavras no checkpoint. Para atualizar a tela basta
    // a etapa do último save confirmado nesta fila. Fora dela, vale o registro no banco.
    const stage = detail === 'stage' && this.current?.id === id ? this.current.stage() : null;
    const row = this.db
      .prepare(`SELECT id, state, progress, error, CASE WHEN state = 'rodando' AND ? IS NULL THEN checkpoint END AS checkpoint
                FROM jobs WHERE id = ?`)
      .get(stage, id) as unknown as StatusRow | undefined;
    if (!row) return null;
    if (stage !== null && row.state === 'rodando') return { ...row, checkpoint: { stage } };
    const checkpoint: unknown = row.checkpoint ? JSON.parse(row.checkpoint) : null;
    return { ...row, checkpoint };
  }

  private latestId(type: string, match: Record<string, string>): string | null {
    const keys = Object.keys(match);
    if (keys.some((key) => !/^\w+$/.test(key))) throw new Error('Campo de input inválido.');
    // Mesmo filtro do índice parcial. Ignora JSON corrompido sem excluir o JSON5 que json_extract aceita.
    const validInputFilter = type === 'transcricao' && keys.length > 0 ? ' AND json_valid(input, 2)' : '';
    const where = keys.map((key) => ` AND json_extract(input, '$.${key}') = ?`).join('');
    const row = this.db
      .prepare(`SELECT id FROM jobs WHERE type = ?${validInputFilter}${where} ORDER BY created_at DESC, rowid DESC LIMIT 1`)
      .get(type, ...keys.map((key) => match[key]!)) as { id: string } | undefined;
    return row?.id ?? null;
  }

  retry(id: string): void {
    this.db
      .prepare(
        `UPDATE jobs SET state = 'na-fila', attempts = 0, error = NULL, updated_at = ? WHERE id = ? AND state = 'falhou' AND type IN (${this.types})`,
      )
      .run(new Date().toISOString(), id);
    this.drain();
  }

  /** Ao abrir o app: o que estava rodando (o app caiu) ou pausado volta para a fila e roda. */
  resume(): void {
    this.db
      .prepare(`UPDATE jobs SET state = 'na-fila', updated_at = ? WHERE state IN ('rodando', 'pausado') AND type IN (${this.types})`)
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
    if (this.draining || this.stopped) return;
    const first = this.nextQueued();
    if (first) this.draining = this.runQueue(first);
  }

  private async runQueue(first: JobRow): Promise<void> {
    try {
      let next: JobRow | undefined = first;
      while (next) {
        await this.run(next);
        next = this.stopped ? undefined : this.nextQueued();
      }
    } finally {
      // Liberar na mesma microtarefa que viu a fila vazia, antes do próximo enqueue.
      this.draining = null;
    }
  }

  private nextQueued(): JobRow | undefined {
    return this.db
      .prepare(`SELECT * FROM jobs WHERE state = 'na-fila' AND type IN (${this.types}) ORDER BY created_at LIMIT 1`)
      .get() as unknown as JobRow | undefined;
  }

  private async run(row: JobRow): Promise<void> {
    const handler = this.handlers[row.type] as JobHandler<unknown, unknown>;
    const controller = new AbortController();
    let checkpoint: unknown = row.checkpoint ? JSON.parse(row.checkpoint) : null;
    let stage = checkpointStage(checkpoint);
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
        stage = checkpointStage(next);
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
    this.current = { id: row.id, controller, done, stage: () => stage };
    await done;
    this.current = null;
  }

  private setState(id: string, state: JobState, error: string | null = null): void {
    this.db
      .prepare('UPDATE jobs SET state = ?, error = ?, updated_at = ? WHERE id = ?')
      .run(state, error, new Date().toISOString(), id);
  }
}

function checkpointStage(checkpoint: unknown): string | null {
  if (!checkpoint || typeof checkpoint !== 'object' || !('stage' in checkpoint)) return null;
  return typeof checkpoint.stage === 'string' ? checkpoint.stage : null;
}

function toSummary(row: SummaryRow): JobSummary {
  return {
    id: row.id,
    type: row.type,
    state: row.state,
    progress: row.progress,
    error: row.error,
    updatedAt: row.updated_at,
  };
}
