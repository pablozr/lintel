export const projectsChannels = {
  list: 'projects:list',
  create: 'projects:create',
  open: 'projects:open',
  rename: 'projects:rename',
  archive: 'projects:archive',
  history: 'projects:history',
  restore: 'projects:restore',
  hasDocument: 'projects:hasDocument',
  documents: 'projects:documents',
  approve: 'projects:approve',
  diff: 'projects:diff',
  backUp: 'projects:back-up',
  restoreBackup: 'projects:restore-backup',
  setAudioRetention: 'projects:set-audio-retention',
  redaction: 'projects:redaction',
  setRedaction: 'projects:set-redaction',
  vocabulary: 'projects:vocabulary',
  setVocabulary: 'projects:set-vocabulary',
} as const;

/**
 * As etapas na ordem do fluxo. O id é também o nome da pasta da etapa no projeto; `extras` são os
 * outros caminhos dela na raiz, que entram nas versões, nos documentos e na aprovação.
 */
export const STAGES: readonly StageInfo[] = [
  { id: 'reunioes', label: 'Reunião', folder: 'reunioes', extras: [] },
  { id: 'ata', label: 'Ata', folder: 'ata', extras: [] },
  { id: 'requisitos', label: 'Requisitos', folder: 'requisitos', extras: [] },
  { id: 'arquitetura', label: 'Arquitetura', folder: 'arquitetura', extras: [] },
  { id: 'roadmap', label: 'Roadmap e ADRs', folder: 'roadmap', extras: ['adr', 'AGENTS.md'] },
];

export type StageId = 'reunioes' | 'ata' | 'requisitos' | 'arquitetura' | 'roadmap';

export interface StageInfo {
  id: StageId;
  label: string;
  folder: string;
  extras: readonly string[];
}

/** `desatualizada`: aprovada, mas uma etapa anterior mudou depois da versão aprovada (ADR-0005). */
export type StageStatus = 'nao-iniciada' | 'rodando' | 'esperando-voce' | 'aprovada' | 'desatualizada';

export interface StageSummary {
  id: StageId;
  label: string;
  status: StageStatus;
  /**
   * O documento espera aprovação, mas foi feito antes da última mudança de uma etapa anterior. Não é
   * um aviso (ADR-0034): só faz a aprovação da anterior pedir uma atualização. Vem ao abrir ou aprovar.
   */
  behind?: boolean;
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
  /** A versão foi marcada como aprovada (tag `<etapa>-aprovado-vN`, ADR-0011). */
  approval?: StageApproval;
}

export interface StageApproval {
  /** O N da tag `<etapa>-aprovado-vN`. */
  version: number;
  /** Quem aprovou, como o usuário escreveu. */
  by: string;
  date: string;
}

/** Um `.md` da pasta da etapa, para o painel do artefato. */
export interface StageDocument {
  /** Caminho dentro da pasta da etapa, com `/`: `ata.md`, `2026-12-17-1430/notas.md`. O dos `extras`, a partir da raiz. */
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

/** Uma cópia pronta e conferida (ADR-0031). */
export interface ProjectBackupInfo {
  dir: string;
  files: number;
  bytes: number;
  /** Links que ficaram de fora, relativos à pasta do projeto. */
  skipped: string[];
}

export interface ProjectsApi {
  list(): Promise<ProjectSummary[]>;
  create(input: CreateProjectInput): Promise<ProjectSummary>;
  open(id: string): Promise<ProjectSummary>;
  rename(id: string, name: string): Promise<ProjectSummary>;
  archive(id: string): Promise<ProjectSummary>;
  history(id: string, stage: StageId): Promise<StageVersion[]>;
  restore(id: string, stage: StageId, hash: string): Promise<StageVersion[]>;
  hasDocument(id: string, stage: StageId): Promise<boolean>;
  documents(id: string, stage: StageId): Promise<StageDocument[]>;
  /** Marca a versão atual da etapa como aprovada por `by` e devolve o projeto com os estados novos. */
  approve(id: string, stage: StageId, by: string): Promise<ProjectSummary>;
  /** O que a versão `hash` mudou nos documentos da etapa, comparada com a versão anterior dela. */
  diff(id: string, stage: StageId, hash: string): Promise<DiffFile[]>;
  /** Copia o projeto, com o áudio e o histórico, para uma pasta nova dentro de `dir`. */
  backUp(id: string, dir: string): Promise<ProjectBackupInfo>;
  /** Traz de volta uma cópia feita por `backUp`. Recusa se o projeto ainda existe neste computador. */
  restoreBackup(dir: string): Promise<ProjectSummary>;
  /** Por quantos dias guardar o áudio das reuniões; null é nunca apagar (ADR-0032). */
  setAudioRetention(id: string, days: number | null): Promise<void>;
  /** Os nomes trocados por marcadores antes de ir ao agente; null se o projeto não oculta dados (ADR-0033). */
  redaction(id: string): Promise<string[] | null>;
  /** Liga com a lista de nomes (vazia: só CPF, telefone e e-mail) ou desliga com null. */
  setRedaction(id: string, names: string[] | null): Promise<void>;
  /** Os termos que a transcrição do projeto prefere (ADR-0035). */
  vocabulary(id: string): Promise<string[]>;
  setVocabulary(id: string, terms: string[]): Promise<void>;
}

/** Um documento mudado numa versão, com o caminho relativo à pasta da etapa. */
export interface DiffFile {
  path: string;
  /** `novo` e `apagado` quando o arquivo entrou ou saiu inteiro. */
  change: 'novo' | 'mudou' | 'apagado';
  lines: DiffLine[];
}

/** `salto` marca o trecho sem mudança que ficou de fora entre dois blocos. */
export interface DiffLine {
  kind: 'entrou' | 'saiu' | 'igual' | 'salto';
  text: string;
  /** Num `salto`, a cerca de código que ficou aberta em cada lado: o que vem depois dele é código. */
  fences?: Record<'entrou' | 'saiu', string | null>;
}
