export const settingsChannels = {
  get: 'settings:get',
  setDefaultRoot: 'settings:set-default-root',
  chooseFolder: 'settings:choose-folder',
  setAppearance: 'settings:set-appearance',
  setDenoise: 'settings:set-denoise',
  setDetectCalls: 'settings:set-detect-calls',
  setHunches: 'settings:set-hunches',
  agentAccess: 'settings:agent-access',
  acceptAgentNotice: 'settings:accept-agent-notice',
  setAgentAccess: 'settings:set-agent-access',
} as const;

/** Tema da janela: o do Windows ou um fixo. */
export type ThemeChoice = 'sistema' | 'claro' | 'escuro';

export interface Appearance {
  theme: ThemeChoice;
  /** Grão, wash, luz de cena e shader do DESIGN.md. Desligados, as superfícies ficam lisas. */
  materials: boolean;
}

export interface Settings {
  /** Onde os projetos novos são criados. */
  defaultRoot: string;
  appearance: Appearance;
  /** Redução de ruído (GTCRN) antes da separação de falantes. Desligada até o eval mostrar ganho (fase 3b). */
  denoise: boolean;
  /** Avisa quando uma chamada começa, olhando quem usa o microfone (ADR-0045). Desligado de início. */
  detectCalls: boolean;
  /** Pergunta o palpite da pessoa enquanto a arquitetura é gerada (ADR-0054). Desligado de início: gasta uma chamada a mais. */
  hunches: boolean;
}

/** O que outros agentes podem ler pelo servidor MCP (ADR-0044). */
export interface AgentAccessView {
  noticeAccepted: boolean;
  /** O comando que liga o Claude Code ao servidor. */
  command: string;
  projects: {
    id: string;
    name: string;
    shared: boolean;
    /** Se o projeto oculta dados pessoais; null quando a pasta não pôde ser lida. */
    redacting: boolean | null;
  }[];
}

export interface SettingsApi {
  get(): Promise<Settings>;
  setDefaultRoot(path: string): Promise<Settings>;
  /** Abre o seletor de pasta do sistema. Devolve null se o usuário cancelar. */
  chooseFolder(): Promise<string | null>;
  setAppearance(appearance: Appearance): Promise<Settings>;
  setDenoise(on: boolean): Promise<Settings>;
  setDetectCalls(on: boolean): Promise<Settings>;
  /** Ligar volta a perguntar também nos projetos silenciados. */
  setHunches(on: boolean): Promise<Settings>;
  agentAccess(): Promise<AgentAccessView>;
  acceptAgentNotice(): Promise<AgentAccessView>;
  setAgentAccess(projectId: string, shared: boolean): Promise<AgentAccessView>;
}
