export const projectsChannels = {
  list: 'projects:list',
  create: 'projects:create',
  open: 'projects:open',
  rename: 'projects:rename',
  archive: 'projects:archive',
  history: 'projects:history',
  restore: 'projects:restore',
  documents: 'projects:documents',
} as const;

/** As etapas na ordem do fluxo. O id é também o nome da pasta da etapa no projeto. */
export const STAGES = [
  { id: 'reunioes', label: 'Reunião', folder: 'reunioes' },
  { id: 'ata', label: 'Ata', folder: 'ata' },
  { id: 'requisitos', label: 'Requisitos', folder: 'requisitos' },
  { id: 'arquitetura', label: 'Arquitetura', folder: 'arquitetura' },
  { id: 'roadmap', label: 'Roadmap e ADRs', folder: 'roadmap' },
] as const;

export type StageId = (typeof STAGES)[number]['id'];
export type StageStatus = 'nao-iniciada' | 'rodando' | 'esperando-voce' | 'aprovada';

export interface StageSummary {
  id: StageId;
  label: string;
  status: StageStatus;
}

export interface ProjectSummary {
  id: string;
  name: string;
  dir: string;
  createdAt: string;
  archived: boolean;
  stages: StageSummary[];
}

export interface StageVersion {
  hash: string;
  date: string;
  message: string;
}

/** Um `.md` da pasta da etapa, para o painel do artefato. */
export interface StageDocument {
  /** Caminho dentro da pasta da etapa, com `/`: `ata.md`, `2026-12-17-1430/notas.md`. */
  path: string;
  content: string;
}

export interface CreateProjectInput {
  /** Sem nome, o projeto leva o nome da pasta escolhida em `dir`. */
  name?: string;
  /** Pasta onde a pasta do projeto vai ser criada. Sem ela, usa a pasta-raiz padrão. */
  root?: string;
  /**
   * A pasta escolhida já é o projeto, como no seletor de pasta do T3 Code: vazia, vira projeto
   * novo; com um `projeto.yaml`, entra na lista como está.
   */
  dir?: string;
}

export interface ProjectsApi {
  list(): Promise<ProjectSummary[]>;
  create(input: CreateProjectInput): Promise<ProjectSummary>;
  open(id: string): Promise<ProjectSummary>;
  rename(id: string, name: string): Promise<ProjectSummary>;
  archive(id: string): Promise<ProjectSummary>;
  history(id: string, stage: StageId): Promise<StageVersion[]>;
  restore(id: string, stage: StageId, hash: string): Promise<StageVersion[]>;
  documents(id: string, stage: StageId): Promise<StageDocument[]>;
}
