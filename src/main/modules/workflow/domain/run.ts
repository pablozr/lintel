import type { ProviderId, RunState, RunSummary, StageId } from '../../../../shared/contracts';

export interface RunRecord {
  id: string;
  projectId: string;
  stage: StageId;
  sessionId: string;
  provider: ProviderId;
  skill: string;
  /** O pedido da pessoa, como ela escreveu. */
  request: string;
  /** Modelo e raciocínio escolhidos no composer. Null: o padrão do CLI. */
  model: string | null;
  effort: string | null;
  state: RunState;
  error: string | null;
  jobId: string | null;
}

/** Uma sessão de um provedor numa thread. A thread é a etapa do projeto. */
export interface SessionRecord {
  id: string;
  projectId: string;
  stage: StageId;
  provider: ProviderId;
  /** O id que o provedor deu à sessão, para retomar. Null até a primeira resposta. */
  providerSessionId: string | null;
  /** A impressão da lista de dados ocultos com que a sessão começou, ou null se nada estava oculto (ADR-0033). */
  redaction: string | null;
}

export const ACTIVE_RUN_STATES: readonly RunState[] = ['na-fila', 'rodando'];

export function toRunSummary(run: RunRecord): RunSummary {
  return { id: run.id, state: run.state, provider: run.provider, model: run.model, skill: run.skill, error: run.error };
}

export class ConsentRequired extends Error {}
export class RunInProgress extends Error {}
export class UnknownSkill extends Error {}

/** Mensagens de commit no formato `<escopo>: <o que mudou>`. */
export const runCommitMessage = (folder: string, skill: string, provider: ProviderId) =>
  `${folder}: ${skill} via ${provider}`;
export const manualEditsCommitMessage = 'projeto: alterações feitas fora do Lintel';

/** Sem resposta nova, o que mandar ao provedor quando o job retoma depois de o app fechar. */
export const RESUME_PROMPT = 'O app foi fechado no meio desta tarefa. Continue de onde parou e termine.';

export function message(role: 'voce' | 'sistema', provider: ProviderId, text: string, runId: string, model: string | null = null) {
  return { role, provider, model, text, runId, tools: [], files: [], diff: null, commit: null, thinking: null };
}
