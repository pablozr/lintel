import type { StageDocument, StageVersion } from '../../../../shared/contracts';
import type { ApprovalTag } from '../domain/approval';
import type { ProjectMeta } from '../domain/project';

/** A pasta do projeto com git: a fonte da verdade (ADR-0008). */
export interface ProjectStore {
  exists(dir: string): Promise<boolean>;
  /** Cria a pasta, a estrutura inicial, o `git init` e o commit inicial. */
  create(dir: string, meta: ProjectMeta): Promise<void>;
  /** Lê o `projeto.yaml`. Devolve null se a pasta não for um projeto. */
  read(dir: string): Promise<ProjectMeta | null>;
  /** Grava o `projeto.yaml` e faz um commit com a mensagem dada. */
  saveMeta(dir: string, meta: ProjectMeta, message: string): Promise<void>;
  /** Pastas de projeto (com `projeto.yaml`) logo abaixo da pasta-raiz. */
  findProjects(root: string): Promise<string[]>;
  /** Commits que mexeram na pasta, do mais novo para o mais antigo. */
  history(dir: string, folder: string): Promise<StageVersion[]>;
  /** Os `.md` da pasta (e das subpastas), em ordem de caminho. */
  documents(dir: string, folder: string): Promise<StageDocument[]>;
  /** Põe a pasta como estava no commit dado e grava isso num commit novo. */
  restore(dir: string, folder: string, hash: string, message: string): Promise<void>;
  /** O diff unificado dos `.md` da pasta entre dois commits; `from` null compara com o vazio. */
  diff(dir: string, folder: string, from: string | null, to: string): Promise<string>;
  /** As tags `<etapa>-aprovado-vN` do projeto (ADR-0011). */
  approvals(dir: string): Promise<ApprovalTag[]>;
  /** Marca com a tag o último commit que mexeu na pasta. */
  approve(dir: string, folder: string, tag: string, message: string): Promise<void>;
  /** Algum commit depois de `hash` mexeu nessas pastas. */
  changedSince(dir: string, hash: string, folders: readonly string[]): Promise<boolean>;
}
