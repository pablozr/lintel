import type { Diagram } from '../diagram';
import type { ProviderId } from './workflow.contract';

/**
 * Versão do aviso de envio do código. É separada da `CONSENT_VERSION`: mudar este texto não pede de
 * novo o aviso geral dos provedores (ADR-0017).
 */
export const CODE_CONSENT_VERSION = 2;

/** Arquivos que ficaram fora da cópia, por motivo. */
export interface CodeExclusionGroup {
  reason: string;
  label: string;
  /** Ficou fora para proteger a pessoa (segredo, instrução, link), e não só por tamanho ou formato. */
  security: boolean;
  paths: string[];
}

export interface CodeProviderStatus {
  id: ProviderId;
  label: string;
  /** Por que este provedor não pode ler o código, ou null se pode. */
  blocked: string | null;
  /** O aviso foi aceito para este repositório e este provedor. */
  accepted: boolean;
}

export interface CodeLinkView {
  /** A pasta ligada nesta máquina, ou null sem ligação. */
  path: string | null;
  /** O que impede de ler a pasta agora. */
  problem: string | null;
  /** Os arquivos que iriam ao agente. */
  files: string[];
  excluded: CodeExclusionGroup[];
  providers: CodeProviderStatus[];
}

export type DiagramChange = 'entra' | 'sai' | 'muda' | 'fica';

export interface NodeChange {
  id: string;
  label: string;
  change: DiagramChange;
  /** O que mudou numa caixa que fica: rótulo, tipo, grupo ou gargalo. */
  details: string[];
}

export interface EdgeChange {
  from: string;
  to: string;
  label: string;
  change: DiagramChange;
  details: string[];
}

export interface DiagramChanges {
  nodes: NodeChange[];
  edges: EdgeChange[];
}

export interface CurrentStateApproval {
  version: number;
  by: string;
  date: string;
  /** O estado atual no disco ainda é o aprovado. */
  upToDate: boolean;
}

export interface CurrentStateView {
  linked: boolean;
  /** Já existe algum arquivo em atual/. */
  generated: boolean;
  diagram: Diagram | null;
  summary: string | null;
  problems: string[];
  approval: CurrentStateApproval | null;
  /** O que a proposta de arquitetura muda no estado atual, ou null enquanto falta um dos dois. */
  changes: DiagramChanges | null;
}

export interface CodeApi {
  get(projectId: string): Promise<CodeLinkView>;
  /** Abre o seletor de pasta do sistema. Cancelar não muda nada. */
  link(projectId: string): Promise<CodeLinkView>;
  unlink(projectId: string): Promise<CodeLinkView>;
  acceptConsent(projectId: string, provider: ProviderId): Promise<CodeLinkView>;
  state(projectId: string): Promise<CurrentStateView>;
  approve(projectId: string, by: string): Promise<CurrentStateView>;
}

export const codeChannels = {
  get: 'code:get',
  link: 'code:link',
  unlink: 'code:unlink',
  acceptConsent: 'code:accept-consent',
  state: 'code:state',
  approve: 'code:approve',
} as const;
