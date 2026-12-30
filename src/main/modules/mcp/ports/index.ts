import type { ProjectMeta } from '../../projects';
import type { RedactionEntry } from '../../workflow';
import type { QuotedSegment } from '../../artifacts';

export interface MeetingContent {
  id: string;
  /** O dia da reunião, `aaaa-mm-dd`, ou vazio se a ficha não diz. */
  date: string;
  segments: readonly QuotedSegment[];
}

/** A pasta de um projeto, só para ler. */
export interface ProjectContent {
  meta(): Promise<ProjectMeta | null>;
  /** Um arquivo do projeto pelo caminho a partir da raiz, ou null se ele não existe. */
  file(path: string): Promise<string | null>;
  meetings(): Promise<MeetingContent[]>;
  /** O que ficou de fora da leitura, sem nenhum caminho do disco. */
  readonly warnings: readonly string[];
}

/** Os dados do app numa chamada: abre, lê e fecha, para a próxima ver o que mudou. */
export interface AccessSession {
  shared(): readonly string[];
  projectDir(id: string): string | null;
  content(dir: string): ProjectContent;
  markers(projectId: string): readonly RedactionEntry[];
  close(): void;
}

export type OpenAccess = () => AccessSession;
