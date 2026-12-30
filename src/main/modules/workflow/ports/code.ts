import type { CurrentStateApproval, ProviderId } from '../../../../shared/contracts';
import type { FilteredCode } from '../domain/code-filter';

export interface ConsentRecord {
  acceptedAt: string;
  version: number;
}

/** A ligação de um projeto com um repositório desta máquina (ADR-0049). Nunca vai para o git do projeto. */
export interface CodeLink {
  path: string;
  /** Os aceites do aviso para este repositório, por provedor. Outro repositório começa sem nenhum. */
  consents: Partial<Record<ProviderId, ConsentRecord>>;
}

export interface CodeLinks {
  get(projectId: string): CodeLink | null;
  set(projectId: string, link: CodeLink | null): void;
}

/** O repositório ligado, só para leitura: nada é escrito nele nem executado a partir dele. */
export interface CodeSource {
  /** A raiz do repositório git em `dir`. Lança, com o motivo, se a pasta não servir. */
  root(dir: string): Promise<string>;
  /** Os arquivos rastreados, já filtrados. */
  read(repo: string): Promise<FilteredCode>;
  /** `repo` é uma das pastas, está dentro de uma ou contém uma. */
  overlaps(repo: string, dirs: readonly string[]): Promise<boolean>;
}

/** A pasta temporária em que o agente trabalha: a cópia do código em `codigo/` e o estado atual em `atual/`. */
export interface CodeWorkspace {
  create(runId: string, files: readonly { path: string; content: string }[]): Promise<string>;
  remove(runId: string): Promise<void>;
  /** As sobras de um app que caiu no meio de uma execução. */
  removeAll(): Promise<void>;
}

export interface LinkedCode {
  links: CodeLinks;
  source: CodeSource;
  workspace: CodeWorkspace;
  /** O portão do estado atual (o módulo projects). */
  approvals: {
    get(dir: string): Promise<CurrentStateApproval | null>;
    approve(dir: string, by: string): Promise<void>;
  };
  /** O seletor de pasta do sistema; null se a pessoa cancelou. */
  chooseFolder(): Promise<string | null>;
  /** Pastas do próprio app, que o repositório ligado não pode conter nem estar dentro. */
  privateDirs(): string[];
}
