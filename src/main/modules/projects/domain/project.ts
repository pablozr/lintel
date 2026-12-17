import { STAGES, type StageId, type StageStatus } from '../../../../shared/contracts';

/** O que fica no `projeto.yaml`. É a parte do projeto que vale (ADR-0008). */
export interface ProjectMeta {
  id: string;
  name: string;
  createdAt: string;
  archived: boolean;
}

export interface Project extends ProjectMeta {
  /** Caminho absoluto da pasta do projeto. */
  dir: string;
}

export type StageStatuses = Record<StageId, StageStatus>;

/** Pastas criadas em todo projeto novo: uma por etapa, mais a das ADRs. */
export const PROJECT_FOLDERS = [...STAGES.map((stage) => stage.folder), 'adr'] as const;

export const MAX_NAME_LENGTH = 80;

export class InvalidProjectName extends Error {}
export class ProjectNotFound extends Error {}

/** Tira espaços das pontas e recusa nome vazio ou longo demais. */
export function normalizeName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (!trimmed) throw new InvalidProjectName('Dê um nome ao projeto.');
  if (trimmed.length > MAX_NAME_LENGTH)
    throw new InvalidProjectName(`O nome pode ter até ${MAX_NAME_LENGTH} caracteres.`);
  return trimmed;
}

/** Nome da pasta a partir do nome do projeto: sem acento, minúsculo, com hífens. */
export function folderNameFor(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  return slug || 'projeto';
}

export function initialStageStatuses(): StageStatuses {
  return Object.fromEntries(STAGES.map((stage) => [stage.id, 'nao-iniciada'])) as StageStatuses;
}

export function stageFolder(stage: StageId): string {
  const found = STAGES.find((s) => s.id === stage);
  if (!found) throw new Error(`Etapa desconhecida: ${stage}`);
  return found.folder;
}

/** Mensagens de commit padrão. O formato é `<escopo>: <o que mudou>`. */
export const commitMessage = {
  create: (name: string) => `projeto: cria "${name}"`,
  rename: (from: string, to: string) => `projeto: renomeia "${from}" para "${to}"`,
  archive: (name: string) => `projeto: arquiva "${name}"`,
  restore: (folder: string, hash: string) => `${folder}: volta para a versão ${hash.slice(0, 7)}`,
};
