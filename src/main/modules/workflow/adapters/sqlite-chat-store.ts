import { randomUUID } from 'node:crypto';
import type { ChatMessage, MessageRole, ProviderId, RunState, StageId } from '../../../../shared/contracts';
import type { Database } from '../../../platform/db';
import type { RunRecord, SessionRecord } from '../domain/run';
import type { ChatStore, NewMessage } from '../ports';

interface MessageRow {
  id: string;
  run_id: string | null;
  role: MessageRole;
  provider: ProviderId | null;
  text: string;
  meta: string;
  created_at: string;
}

interface SessionRow {
  id: string;
  project_id: string;
  stage: StageId;
  provider: ProviderId;
  provider_session_id: string | null;
  redaction: string | null;
}

interface RunRow {
  id: string;
  project_id: string;
  stage: StageId;
  session_id: string;
  provider: ProviderId;
  skill: string;
  request: string;
  model: string | null;
  effort: string | null;
  state: RunState;
  error: string | null;
  job_id: string | null;
}

type MessageMeta = Pick<ChatMessage, 'tools' | 'files' | 'diff' | 'commit' | 'thinking' | 'model'>;

/** Mensagens, sessões e execuções nas tabelas `messages`, `sessions` e `runs`. */
export class SqliteChatStore implements ChatStore {
  constructor(
    private readonly db: Database,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  messages(projectId: string, stage: StageId): ChatMessage[] {
    const rows = this.db
      .prepare('SELECT * FROM messages WHERE project_id = ? AND stage = ? ORDER BY rowid')
      .all(projectId, stage) as unknown as MessageRow[];
    return rows.map(toMessage);
  }

  previousUserRunId(projectId: string, stage: StageId, currentRunId: string): string | null {
    // Percorre messages_thread de trás para frente, sem ler os diffs em meta.
    const row = this.db
      .prepare(
        `SELECT run_id FROM messages
         WHERE project_id = ? AND stage = ? AND role = 'voce' AND run_id <> ? AND run_id <> ''
         ORDER BY rowid DESC LIMIT 1`,
      )
      .get(projectId, stage, currentRunId) as { run_id: string } | undefined;
    return row?.run_id ?? null;
  }

  addMessage(projectId: string, stage: StageId, message: NewMessage): ChatMessage {
    const id = randomUUID();
    const meta: MessageMeta = { tools: message.tools, files: message.files, diff: message.diff, commit: message.commit, thinking: message.thinking, model: message.model };
    this.db
      .prepare(
        'INSERT INTO messages (id, project_id, stage, run_id, role, provider, text, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(id, projectId, stage, message.runId, message.role, message.provider, message.text, JSON.stringify(meta), this.now());
    const row = this.db.prepare('SELECT * FROM messages WHERE id = ?').get(id) as unknown as MessageRow;
    return toMessage(row);
  }

  latestSession(projectId: string, stage: StageId): SessionRecord | null {
    const row = this.db
      .prepare('SELECT * FROM sessions WHERE project_id = ? AND stage = ? ORDER BY rowid DESC LIMIT 1')
      .get(projectId, stage) as unknown as SessionRow | undefined;
    return row ? toSession(row) : null;
  }

  getSession(id: string): SessionRecord | null {
    const row = this.db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as unknown as SessionRow | undefined;
    return row ? toSession(row) : null;
  }

  createSession(projectId: string, stage: StageId, provider: ProviderId): SessionRecord {
    const id = randomUUID();
    this.db
      .prepare('INSERT INTO sessions (id, project_id, stage, provider, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, projectId, stage, provider, this.now());
    return { id, projectId, stage, provider, providerSessionId: null, redaction: null };
  }

  setProviderSession(sessionId: string, providerSessionId: string, redaction: string | null): void {
    this.db.prepare('UPDATE sessions SET provider_session_id = ?, redaction = ? WHERE id = ?').run(providerSessionId, redaction, sessionId);
  }

  createRun(run: Omit<RunRecord, 'id' | 'state' | 'error' | 'jobId'>): RunRecord {
    const id = randomUUID();
    const now = this.now();
    this.db
      .prepare(
        `INSERT INTO runs (id, project_id, stage, session_id, provider, skill, request, model, effort, state, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'na-fila', ?, ?)`,
      )
      .run(id, run.projectId, run.stage, run.sessionId, run.provider, run.skill, run.request, run.model, run.effort, now, now);
    return { ...run, id, state: 'na-fila', error: null, jobId: null };
  }

  getRun(id: string): RunRecord | null {
    const row = this.db.prepare('SELECT * FROM runs WHERE id = ?').get(id) as unknown as RunRow | undefined;
    return row ? toRun(row) : null;
  }

  updateRun(id: string, patch: Partial<Pick<RunRecord, 'state' | 'error' | 'jobId'>>): void {
    const current = this.getRun(id);
    if (!current) return;
    const next = { ...current, ...patch };
    this.db
      .prepare('UPDATE runs SET state = ?, error = ?, job_id = ?, updated_at = ? WHERE id = ?')
      .run(next.state, next.error, next.jobId, this.now(), id);
  }

  activeRun(projectId: string, stage: StageId): RunRecord | null {
    const row = this.db
      .prepare(
        "SELECT * FROM runs WHERE project_id = ? AND stage = ? AND state IN ('na-fila', 'rodando') ORDER BY rowid DESC LIMIT 1",
      )
      .get(projectId, stage) as unknown as RunRow | undefined;
    return row ? toRun(row) : null;
  }
}

function toMessage(row: MessageRow): ChatMessage {
  const meta = JSON.parse(row.meta) as Partial<MessageMeta>;
  return {
    id: row.id,
    role: row.role,
    provider: row.provider,
    text: row.text,
    createdAt: row.created_at,
    runId: row.run_id,
    tools: meta.tools ?? [],
    files: meta.files ?? [],
    diff: meta.diff ?? null,
    commit: meta.commit ?? null,
    thinking: meta.thinking ?? null,
    model: meta.model ?? null,
  };
}

function toSession(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    stage: row.stage,
    provider: row.provider,
    providerSessionId: row.provider_session_id,
    redaction: row.redaction,
  };
}

function toRun(row: RunRow): RunRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    stage: row.stage,
    sessionId: row.session_id,
    provider: row.provider,
    skill: row.skill,
    request: row.request,
    model: row.model,
    effort: row.effort,
    state: row.state,
    error: row.error,
    jobId: row.job_id,
  };
}
