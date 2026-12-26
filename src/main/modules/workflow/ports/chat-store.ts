import type { ChatMessage, ProviderId, StageId } from '../../../../shared/contracts';
import type { RunRecord, SessionRecord } from '../domain/run';

export type NewMessage = Omit<ChatMessage, 'id' | 'createdAt'>;

/** Mensagens, sessões e execuções de cada thread, no SQLite. */
export interface ChatStore {
  messages(projectId: string, stage: StageId): ChatMessage[];
  previousUserRunId(projectId: string, stage: StageId, currentRunId: string): string | null;
  addMessage(projectId: string, stage: StageId, message: NewMessage): ChatMessage;

  latestSession(projectId: string, stage: StageId): SessionRecord | null;
  getSession(id: string): SessionRecord | null;
  createSession(projectId: string, stage: StageId, provider: ProviderId): SessionRecord;
  setProviderSession(sessionId: string, providerSessionId: string, redaction: string | null): void;

  createRun(run: Omit<RunRecord, 'id' | 'state' | 'error' | 'jobId'>): RunRecord;
  getRun(id: string): RunRecord | null;
  updateRun(id: string, patch: Partial<Pick<RunRecord, 'state' | 'error' | 'jobId'>>): void;
  /** A execução na fila ou rodando nesta thread. */
  activeRun(projectId: string, stage: StageId): RunRecord | null;
}
