import type { Track } from './meetings.contract';
import type { StageId } from './projects.contract';

export const workflowChannels = {
  thread: 'workflow:thread',
  send: 'workflow:send',
  cancel: 'workflow:cancel',
  providers: 'workflow:providers',
  acceptConsent: 'workflow:accept-consent',
  skills: 'workflow:skills',
  getSettings: 'workflow:get-settings',
  setSettings: 'workflow:set-settings',
  models: 'workflow:models',
  catchUp: 'workflow:catch-up',
  cancelCatchUp: 'workflow:cancel-catch-up',
  /** Do main para o renderer: o stream de uma execução. */
  event: 'workflow:event',
} as const;

/** O motor que roda a etapa (ADR-0006). São intercambiáveis. */
export type ProviderId = 'claude' | 'codex' | 'opencode';

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  /** Política de privacidade do provedor, citada no aviso de dados (ADR-0017). */
  privacyUrl: string;
  termsUrl: string;
}

export const PROVIDERS: readonly ProviderInfo[] = [
  {
    id: 'claude',
    label: 'Claude Code',
    privacyUrl: 'https://www.anthropic.com/legal/privacy',
    termsUrl: 'https://www.anthropic.com/legal/consumer-terms',
  },
  {
    id: 'codex',
    label: 'Codex',
    privacyUrl: 'https://openai.com/policies/row-privacy-policy/',
    termsUrl: 'https://openai.com/policies/row-terms-of-use/',
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    privacyUrl: 'https://opencode.ai/legal/privacy-policy',
    termsUrl: 'https://opencode.ai/legal/terms-of-service',
  },
];

/** Versão do texto do aviso de dados. Mudou o texto? Suba o número: o aviso volta para todos (ADR-0017). */
export const CONSENT_VERSION = 1;

/** Assinatura ou chave de API (ADR-0022). O OpenCode depende do provedor configurado nele. */
export type LoginMode = 'assinatura' | 'chave-api' | 'configurado-no-opencode';

export interface LoginCommand {
  label: string;
  command: string;
}

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  installed: boolean;
  loggedIn: boolean;
  mode: LoginMode | null;
  /** Uma linha para a tela: versão, conta ou o erro do CLI. */
  detail: string;
  /** Como instalar e logar, pelos dois caminhos (ADR-0022). */
  commands: LoginCommand[];
  /** Data do aceite do aviso de dados, ou null se ele ainda não foi aceito (ADR-0017). */
  consentAcceptedAt: string | null;
}

export interface SkillInfo {
  name: string;
  description: string;
  /** As etapas em que a skill aparece no chat (`etapas` no frontmatter), ou null para todas. */
  stages: StageId[] | null;
}

/**
 * Um modelo que o CLI do provedor oferece, lido dele mesmo. `id` null é o padrão do CLI:
 * a execução não manda modelo e vale o que a pessoa configurou nele.
 */
export interface ModelOption {
  id: string | null;
  label: string;
  description: string;
  /** Níveis de raciocínio que o modelo aceita, na ordem do mais leve ao mais fundo. Vazio: não escolhe. */
  efforts: string[];
}

export interface ModelCatalog {
  provider: ProviderId;
  models: ModelOption[];
  /** Por que a lista não veio, quando o CLI não respondeu. A tela ainda oferece o padrão. */
  error: string | null;
}

export interface WorkflowSettings {
  defaultProvider: ProviderId;
  /** Provedor de cada etapa. Sem valor, vale o padrão. */
  stageProviders: Partial<Record<StageId, ProviderId>>;
}

export type MessageRole = 'voce' | 'agente' | 'sistema' | 'erro';

export interface ToolCall {
  name: string;
  /** O alvo da ferramenta, quando há um: caminho, padrão de busca. */
  detail: string;
  ok: boolean;
}

/** O raciocínio que o provedor mostrou antes de responder. */
export interface Thinking {
  text: string;
  /** Do começo da execução ao último pedaço de raciocínio. */
  ms: number;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  provider: ProviderId | null;
  /** O modelo pedido ao provedor. Null: o padrão do CLI (e as mensagens de antes de gravarmos). */
  model: string | null;
  text: string;
  createdAt: string;
  runId: string | null;
  tools: ToolCall[];
  /** Arquivos que a execução mudou, relativos à pasta do projeto. */
  files: string[];
  /** O diff do que entrou no commit, mostrado inline. */
  diff: string | null;
  commit: string | null;
  thinking: Thinking | null;
}

export type RunState = 'na-fila' | 'rodando' | 'pronto' | 'erro' | 'cancelado';

export interface RunSummary {
  id: string;
  state: RunState;
  provider: ProviderId;
  model: string | null;
  skill: string;
  error: string | null;
}

export interface ThreadView {
  projectId: string;
  stage: StageId;
  /** O provedor da sessão atual da thread, ou null se ela ainda não começou. */
  provider: ProviderId | null;
  messages: ChatMessage[];
  /** A execução na fila ou rodando, se houver. */
  activeRun: RunSummary | null;
}

export interface SendMessageInput {
  projectId: string;
  stage: StageId;
  text: string;
  provider: ProviderId;
  skill: string;
  /** Modelo do provedor. Null ou ausente: o padrão do CLI. */
  model?: string | null;
  /** Nível de raciocínio. Null ou ausente: o padrão do modelo. */
  effort?: string | null;
}

/** O que a tela recebe enquanto a execução roda. */
export type RunEventKind =
  | { type: 'estado'; state: RunState }
  | { type: 'texto'; text: string }
  | { type: 'pensamento'; text: string }
  | { type: 'ferramenta'; tool: ToolCall }
  | { type: 'arquivo-alterado'; path: string }
  | { type: 'fim' }
  | { type: 'erro'; message: string };

export interface RunEvent {
  runId: string;
  projectId: string;
  stage: StageId;
  event: RunEventKind;
}

/** Uma fala do texto ao vivo que vai no pedido do "O que perdi?" (ADR-0053). */
export interface CatchUpLine {
  /** Segundos desde o começo da gravação. */
  at: number;
  track: Track | null;
  text: string;
}

export interface CatchUpInput {
  projectId: string;
  provider: ProviderId;
  model: string | null;
  effort: string | null;
  lines: CatchUpLine[];
  /** Até onde ia o último resumo que a pessoa leu, em segundos. Null: este é o primeiro. */
  since: number | null;
}

export interface CatchUpPoint {
  /** O tempo de uma fala enviada, em segundos. Null: o provedor não citou um tempo que exista. */
  at: number | null;
  text: string;
}

/** O resumo do que foi dito até agora. Só existe na tela: nada disto é gravado. */
export interface CatchUp {
  summary: string;
  points: CatchUpPoint[];
  /** O tempo da última fala enviada, em segundos. */
  until: number;
}

export interface WorkflowApi {
  thread(projectId: string, stage: StageId): Promise<ThreadView>;
  send(input: SendMessageInput): Promise<ThreadView>;
  cancel(runId: string): Promise<void>;
  providers(): Promise<ProviderStatus[]>;
  acceptConsent(provider: ProviderId): Promise<ProviderStatus[]>;
  skills(): Promise<SkillInfo[]>;
  getSettings(): Promise<WorkflowSettings>;
  setSettings(settings: WorkflowSettings): Promise<WorkflowSettings>;
  /** Os modelos do provedor. A primeira consulta abre o CLI; depois vem do cache do main. */
  models(provider: ProviderId): Promise<ModelCatalog>;
  /** Resume a gravação em curso. Um pedido novo cancela o anterior. */
  catchUp(input: CatchUpInput): Promise<CatchUp>;
  cancelCatchUp(): Promise<void>;
  /** Assina o stream das execuções. Devolve a função que cancela a assinatura. */
  onEvent(listener: (event: RunEvent) => void): () => void;
}
