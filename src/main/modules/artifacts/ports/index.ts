import type { IssueExportPlan, StageId, StageVersion } from '../../../../shared/contracts';
import type { IssueChange, TrackedIssue } from '../domain/issue-export';
import type { MeetingSegments } from '../domain/requirements';

/** Os arquivos do projeto que os artefatos leem e geram, por caminho relativo à pasta dele. */
export interface ArtifactFiles {
  read(dir: string, path: string): Promise<string | null>;
  write(dir: string, path: string, text: string): Promise<void>;
  /** Os nomes dos arquivos logo abaixo da pasta; vazio se ela não existe. */
  list(dir: string, folder: string): Promise<string[]>;
  remove(dir: string, path: string): Promise<void>;
  /**
   * Recusa a pasta que é link, que nem pasta é, que tem link em qualquer nível ou que está escrita com
   * outras maiúsculas. Um link traria arquivos de fora para o commit. Pasta que não existe passa.
   */
  assertPlainFolder(dir: string, folder: string): Promise<void>;
  /** Null se não existe. Recusa link e o que sai da pasta do projeto, e arquivo maior que o limite. */
  readBytes(dir: string, path: string, maxBytes: number): Promise<Uint8Array | null>;
  /** Recusa gravar através de um link que saia da pasta do projeto. */
  writeBytes(dir: string, path: string, bytes: Uint8Array): Promise<void>;
  /** Sem filtro, inclui toda reunião com transcrição (a cobertura precisa saber se há alguma). */
  meetingSegments(dir: string, names?: ReadonlySet<string>): Promise<MeetingSegments>;
}

/** O projeto e as versões de uma etapa, que o módulo projects conhece. */
export interface StageSource {
  /** Só a pasta do projeto, sem consultar o git. */
  dir(projectId: string): Promise<string>;
  /** Versões do mais novo para o mais antigo, com as aprovações. */
  stage(projectId: string, stage: StageId): Promise<{ dir: string; projectName: string; versions: StageVersion[] }>;
}

/** Imprime uma página HTML em PDF (o `printToPDF` do Electron). */
export interface PdfPrinter {
  print(html: string, footer: string): Promise<Uint8Array>;
}

export interface ArtifactCommits {
  /** Um commit só com estes caminhos, para o que a pessoa muda pelo app. O resto do stage fica. */
  commit(dir: string, paths: readonly string[], message: string): Promise<void>;
  /** O texto do arquivo naquele commit, ou null se ele não existia. */
  read(dir: string, hash: string, path: string): Promise<string | null>;
  /** Os arquivos da pasta que o git versiona. */
  tracked(dir: string, folder: string): Promise<string[]>;
  /** Quais destes caminhos o `.gitignore` cobre; com `/` no fim, é uma pasta. */
  ignored(dir: string, paths: readonly string[]): Promise<string[]>;
}

/** Onde o arquivo exportado vai: o usuário escolhe o arquivo, e ele é gravado lá. */
export interface PdfTarget {
  /** Devolve o caminho escolhido, ou null se o usuário cancelou. */
  choose(defaultName: string): Promise<string | null>;
  write(path: string, bytes: Uint8Array): Promise<void>;
}

/** Um arquivo do pacote, pelo caminho dentro do zip. */
export interface ZipEntry {
  path: string;
  bytes: Uint8Array;
}

export type IssueRepository = IssueExportPlan['repository'];

export interface NewIssue {
  title: string;
  body: string;
  /** Endereço da issue mãe. */
  parent: string | null;
  /** Endereços das issues que precisam ficar prontas antes. */
  blockedBy: string[];
}

/** Onde o time acompanha as tarefas (ADR-0038). */
export interface IssueTracker {
  repository(name: string): Promise<IssueRepository>;
  /** As issues, abertas ou fechadas, com este texto no corpo. */
  list(repository: string, mark: string): Promise<TrackedIssue[]>;
  /** Devolve o endereço da issue criada. */
  create(repository: string, issue: NewIssue): Promise<string>;
  update(url: string, change: IssueChange): Promise<void>;
}

/** O seletor de imagem do sistema; null se a pessoa cancelou. */
export interface ImagePicker {
  choose(maxBytes: number): Promise<Uint8Array | null>;
}

export interface ArtifactsDeps {
  files: ArtifactFiles;
  stages: StageSource;
  printer: PdfPrinter;
  pdf: PdfTarget;
  zip(entries: readonly ZipEntry[]): Uint8Array;
  commits: ArtifactCommits;
  issues: IssueTracker;
  /** Há uma execução do agente na fila ou rodando no projeto. */
  agentActive(projectId: string): boolean;
  clock: { now(): string };
  images: ImagePicker;
}
