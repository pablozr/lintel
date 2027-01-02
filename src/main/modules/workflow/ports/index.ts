import type { Architecture, ProviderId, RunEvent, SkillInfo, StageId, WorkflowSettings } from '../../../../shared/contracts';
import type { AgentPort, Skill } from './agent-port';
import type { ChatStore } from './chat-store';
import type { ConsentRecord, LinkedCode } from './code';
import type { HunchStore } from './hunch-store';
import type { ProjectWorkspace } from './project-workspace';
import type { RedactedCopy, RedactionStore } from './redaction';

export type * from './agent-port';
export type * from './chat-store';
export type * from './code';
export type * from './hunch-store';
export type * from './project-workspace';
export type * from './redaction';

export interface SkillCatalog {
  list(): SkillInfo[];
  get(name: string): Skill | null;
}

/** Preferências de provedor e aceites do aviso de dados, nas configurações do app. */
export interface WorkflowPrefs {
  get(): WorkflowSettings;
  set(settings: WorkflowSettings): void;
  consents(): Partial<Record<ProviderId, ConsentRecord>>;
  acceptConsent(provider: ProviderId, record: ConsentRecord): void;
}

/** A fila de jobs da ADR-0021, vista daqui. */
export interface RunQueue {
  enqueue(runId: string): string;
  /** Para o job: rodando, o sinal dele é abortado com o motivo `cancelar`. */
  cancel(jobId: string): Promise<void>;
}

/** O mesmo contexto que a fila dá a um job (ADR-0021). */
export interface RunContext {
  readonly checkpoint: RunCheckpoint | null;
  save(checkpoint: RunCheckpoint, progress: number): void;
  readonly signal: AbortSignal;
}

export interface RunCheckpoint {
  /** Sessão do provedor já criada: se o app fechar, o job retoma nela. */
  providerSession: string | null;
}

/** O que a checagem de uma etapa achou depois de uma execução. */
export interface StageCheckResult {
  /** Arquivos que o app gerou (o `requisitos.md` do yaml): entram no commit da execução. */
  written: string[];
  /** Problemas da checagem automática, um por linha. */
  problems: string[];
  /** Quantos problemas a revisão lista, ou null se ela não existe. */
  reviewFindings: number | null;
  /** A skill que precisa rodar em seguida, com o que a checagem achou no arquivo dela. */
  next: { skill: string; problems: string[] } | null;
}

/** O que o app faz numa etapa depois de cada execução e antes do commit (o módulo artifacts). */
export interface StageChecks {
  /** `changed`: os arquivos que a execução mudou, com `/`. */
  afterRun(stage: StageId, dir: string, skill: string, changed: readonly string[]): Promise<StageCheckResult>;
}

/** O que os casos de uso de workflow recebem. Montado no container do app. */
export interface WorkflowDeps {
  agents: Record<ProviderId, AgentPort>;
  chat: ChatStore;
  workspace: ProjectWorkspace;
  /** A pasta de um projeto, pelo módulo projects. */
  projectDir(projectId: string): string;
  /** A versão atual no disco corresponde à aprovada pelo responsável (ADR-0005). */
  approved(dir: string, stage: StageId): Promise<boolean>;
  skills: SkillCatalog;
  prefs: WorkflowPrefs;
  queue: RunQueue;
  checks: StageChecks;
  redaction: RedactionStore;
  redactedCopy: RedactedCopy;
  /** O palpite privado (ADR-0054). */
  hunches: { enabled(): boolean; store: HunchStore; readDecisions(yaml: string): Architecture['decisions'] };
  /** O repositório ligado a um projeto que já tem código (ADR-0049). */
  code: LinkedCode;
  /** Manda um evento de execução para a tela. */
  emit(event: RunEvent): void;
  clock: { now(): string };
}
