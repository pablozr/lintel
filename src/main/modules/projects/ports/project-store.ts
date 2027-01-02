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
  /** Falso sem repositório git (baixada como ZIP) ou num clone que não trouxe o histórico inteiro (`--depth`). */
  hasFullHistory(dir: string): Promise<boolean>;
  /** Grava o `projeto.yaml` e faz um commit com a mensagem dada. */
  saveMeta(dir: string, meta: ProjectMeta, message: string): Promise<void>;
  /** Pastas de projeto (com `projeto.yaml`) logo abaixo da pasta-raiz. */
  findProjects(root: string): Promise<string[]>;
  // Em `paths`, os caminhos de uma etapa a partir da raiz: primeiro a pasta dela, depois os extras.
  /** Commits que mexeram nos caminhos, do mais novo para o mais antigo. */
  history(dir: string, paths: readonly string[]): Promise<StageVersion[]>;
  hasDocument(dir: string, paths: readonly string[]): Promise<boolean>;
  /** Os `.md` da etapa, com as subpastas, em ordem de caminho: os da pasta dela e depois os dos extras. */
  documents(dir: string, paths: readonly string[]): Promise<StageDocument[]>;
  /**
   * Põe os caminhos como estavam no commit dado e grava isso num commit novo. Edição que ainda não
   * era versão vira antes um commit próprio, com `pendingMessage`: voltar não apaga trabalho.
   */
  restore(dir: string, paths: readonly string[], hash: string, message: string, pendingMessage: string): Promise<void>;
  /** O diff unificado dos `.md` da etapa entre dois commits, com o arquivo inteiro em volta das mudanças; `from` null compara com o vazio. */
  diff(dir: string, paths: readonly string[], from: string | null, to: string): Promise<string>;
  /** As tags `<etapa>-aprovado-vN` do projeto (ADR-0011). */
  approvals(dir: string): Promise<ApprovalTag[]>;
  /** Marca com a tag o último commit que mexeu nos caminhos. */
  approve(dir: string, paths: readonly string[], tag: string, message: string): Promise<void>;
  /** O commit em que o projeto está, ou null sem nenhum. */
  head(dir: string): Promise<string | null>;
  /** Algum commit depois de `hash` mexeu nesses caminhos. Com `head`, já lido, a resposta pode ser reaproveitada. */
  changedSince(dir: string, hash: string, paths: readonly string[], head?: string): Promise<boolean>;
  // O estado atual de um projeto que já tem código não é uma etapa (ADR-0049).
  /** As tags `atual-aprovado-vN`. */
  stateApprovals(dir: string): Promise<Omit<ApprovalTag, 'stage'>[]>;
  /** Há mudança nos caminhos que ainda não é versão. */
  hasPending(dir: string, paths: readonly string[]): Promise<boolean>;
  /** Grava como versão o que mudou nos caminhos. */
  commitPending(dir: string, paths: readonly string[], message: string): Promise<void>;
}
