import { STAGES, type StageId, type StageStatus } from '../../../../shared/contracts';

/** O que fica no `projeto.yaml`. É a parte do projeto que vale (ADR-0008). */
export interface ProjectMeta {
  id: string;
  name: string;
  createdAt: string;
  archived: boolean;
  /** Por quantos dias guardar o áudio das reuniões (ADR-0032). Sem ele, o app nunca propõe apagar. */
  audioDays?: number;
  /** Os nomes que viram marcadores antes de ir ao agente (ADR-0033). Vazia, só CPF, telefone e e-mail. Sem ela, nada é oculto. */
  hiddenNames?: string[];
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

/** O prazo do áudio, ou undefined se o valor não for um número inteiro de dias: na dúvida, o áudio fica. */
export function toAudioDays(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 ? value : undefined;
}

/** Caracteres que um nome de arquivo ou um texto entre aspas não aceita: o nome volta para dentro dos dois. */
const FORBIDDEN_IN_NAME = /[/\\"<>:|?*\r\n\t]/;

/** A lista de nomes a ocultar como a pessoa digitou, sem vazios nem repetidos. */
export function normalizeHiddenNames(names: readonly string[]): string[] {
  const cleaned = names.map((name) => name.trim().replace(/ +/g, ' ')).filter(Boolean);
  const invalid = cleaned.find((name) => FORBIDDEN_IN_NAME.test(name));
  if (invalid) throw new Error(`O nome ${invalid} tem um caractere que não pode ser usado. Escreva só o nome, um por linha.`);
  const short = cleaned.find((name) => name.length < 2);
  if (short) throw new Error(`"${short}" é curto demais: esconderia letras soltas no texto. Escreva o nome inteiro.`);
  const seen = new Set<string>();
  return cleaned.filter((name) => !seen.has(name.toLowerCase()) && seen.add(name.toLowerCase()));
}

/**
 * O `ocultarDados` do yaml. Na dúvida, oculta: um valor que o app não entende não desliga a proteção, e um nome
 * com caractere proibido, escrito à mão, vira dois em vez de impedir o projeto de abrir.
 */
export function toHiddenNames(value: unknown): string[] | undefined {
  if (value === undefined || value === null || value === false) return undefined;
  const names = (value as { nomes?: unknown }).nomes;
  const texts = Array.isArray(names) ? names.filter((name) => typeof name === 'string') : [];
  return normalizeHiddenNames(texts.flatMap((name) => name.split(FORBIDDEN_IN_NAME)).filter((name) => name.trim().length > 1));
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

/** Mensagens de commit padrão. O formato é `<escopo>: <o que mudou>`. */
export const commitMessage = {
  create: (name: string) => `projeto: cria "${name}"`,
  rename: (from: string, to: string) => `projeto: renomeia "${from}" para "${to}"`,
  archive: (name: string) => `projeto: arquiva "${name}"`,
  audioRetention: (days: number | undefined) =>
    days ? `projeto: guarda o áudio por ${days} ${days === 1 ? 'dia' : 'dias'}` : 'projeto: guarda o áudio sem prazo',
  redaction: (names: readonly string[] | null) => (names ? 'projeto: oculta dados pessoais do agente' : 'projeto: deixa de ocultar dados pessoais do agente'),
  /** O que a pessoa editou à mão e ainda não era versão, guardado antes de voltar para outra. */
  pendingEdits: 'projeto: edições guardadas antes de voltar de versão',
  restore: (folder: string, hash: string) => `${folder}: volta para a versão ${hash.slice(0, 7)}`,
};
