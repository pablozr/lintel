import type { LoginMode, ModelOption, ProviderId, SkillInfo, ToolCall } from '../../../../shared/contracts';

/** Uma skill lida de `skills/<nome>/SKILL.md` (ADR-0007). */
export interface Skill extends SkillInfo {
  /** Pasta da skill, copiada para o projeto pelo adapter que lê skills nativamente. */
  dir: string;
  /** A skill pesquisa na internet (`web: true` no frontmatter). As outras rodam sem rede. */
  web: boolean;
  /** As instruções, sem o frontmatter. Vão no prompt dos provedores sem skill nativa. */
  instructions: string;
}

export interface AgentRunInput {
  /** Pasta do projeto. O provedor não sai dela. */
  cwd: string;
  prompt: string;
  skill: Skill;
  /** Onde a etapa pode escrever (ADR-0020). O adapter aplica no provedor quando ele suporta. */
  scope: readonly string[];
  /** Sessão do provedor a retomar, ou null para começar uma. */
  resume: string | null;
  /** Carregar a skill nesta mensagem: sessão nova ou skill diferente da mensagem anterior. */
  loadSkill: boolean;
  /** Modelo do provedor, ou null para o padrão do CLI. */
  model: string | null;
  /** Nível de raciocínio, ou null para o padrão do modelo. O adapter ignora o que o provedor não aceita. */
  effort: string | null;
  signal: AbortSignal;
}

/** Uma pergunta de texto, sem ferramenta, sem skill e sem conversa (ADR-0053). */
export interface AgentAskInput {
  /** Uma pasta sem nada do projeto: o CLI precisa de uma. */
  cwd: string;
  /** O que o provedor deve fazer. Vai separado do material quando ele aceita. */
  instructions: string;
  prompt: string;
  model: string | null;
  effort: string | null;
  signal: AbortSignal;
}

export type AgentEvent =
  /** O provedor criou (ou confirmou) a sessão. Guarde para retomar. */
  | { type: 'sessao'; session: string }
  /** Um pedaço da resposta. Os pedaços se somam. */
  | { type: 'texto'; text: string }
  /** Um pedaço do raciocínio do modelo (o resumo que o provedor mostra). Os pedaços se somam. */
  | { type: 'pensamento'; text: string }
  | { type: 'ferramenta'; tool: ToolCall }
  | { type: 'arquivo-alterado'; path: string }
  /** O provedor barrou uma escrita fora do escopo (primeira camada da ADR-0020). */
  | { type: 'bloqueado'; path: string }
  | { type: 'fim' }
  | { type: 'erro'; message: string };

export interface LoginCheck {
  installed: boolean;
  loggedIn: boolean;
  mode: LoginMode | null;
  detail: string;
}

/**
 * Um provedor de IA (ADR-0006). Retomar uma sessão é chamar `run` com `resume`.
 * O stream termina com `fim` ou `erro`; cancelar o sinal encerra o processo do provedor.
 */
export interface AgentPort {
  readonly provider: ProviderId;
  run(input: AgentRunInput): AsyncIterable<AgentEvent>;
  /** Pergunta e resposta: o provedor não lê arquivo, não escreve e não usa a rede. Termina como o `run`. */
  ask(input: AgentAskInput): AsyncIterable<AgentEvent>;
  checkLogin(): Promise<LoginCheck>;
  /** Os modelos que o CLI oferece, com o padrão dele (`id` null) primeiro. Lança se o CLI não responder. */
  listModels(): Promise<ModelOption[]>;
}
