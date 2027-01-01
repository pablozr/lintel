import type { ProjectSummary, StageId, StageStatus, StageSummary } from '../../../shared/contracts';
import type { Inline } from '../../../shared/markdown';

const MEETING_IDS = /\b\d{4}-\d{2}-\d{2}-\d{4}(?:-\d+)?\b/g;

/**
 * A última reunião (`2026-12-17-1430`) citada nas partes antes de `index`, ou null: na origem de
 * um requisito ("Marina, reunião 2026-12-17-1430 `12:34`"), a reunião do tempo.
 */
export function meetingBefore(parts: readonly Inline[], index: number): string | null {
  for (let i = index - 1; i >= 0; i--) {
    const found = parts[i]?.text.match(MEETING_IDS);
    if (found) return found.at(-1) ?? null;
  }
  return null;
}

const graphemes = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' });

/** A primeira letra do nome, ou o emoji inteiro; um ponto se o nome está vazio. */
export function initial(name: string): string {
  const [first] = graphemes.segment(name.trim());
  return first?.segment ?? '·';
}

/** `12:34` ou `1:02:03` em segundos. */
export function clockSeconds(text: string): number {
  return text.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

export const statusLabel: Record<StageStatus, string> = {
  'nao-iniciada': 'Não iniciada',
  rodando: 'Rodando',
  'esperando-voce': 'Esperando você',
  aprovada: 'Aprovada',
  desatualizada: 'Desatualizada',
};

/** Pede uma ação sua: revisar e aprovar, ou atualizar porque uma etapa anterior mudou. */
export function needsYou(status: StageStatus): boolean {
  return status === 'esperando-voce' || status === 'desatualizada';
}

/** O sinal de uma etapa fora do projeto aberto: na paleta, no anel e no início. */
export type StageMark = 'feito' | 'revisar' | 'atualizar' | 'rodando' | 'falta' | 'neutro';

const MARKS: Record<StageStatus, StageMark> = {
  aprovada: 'feito',
  'esperando-voce': 'revisar',
  desatualizada: 'atualizar',
  rodando: 'rodando',
  'nao-iniciada': 'falta',
};

/** A Reunião não tem aprovação: está feita quando já há ata. Antes, pode haver reunião gravada e a lista não sabe: fica sem estado. */
export function stageMark(stage: StageSummary, stages: readonly StageSummary[]): StageMark {
  if (stage.id !== 'reunioes') return MARKS[stage.status];
  return stages.some((s) => s.id === 'ata' && s.status !== 'nao-iniciada') ? 'feito' : 'neutro';
}

/** O mesmo estado do sinal, por escrito; vazio quando não há o que afirmar. */
export function stageNote(stage: StageSummary, stages: readonly StageSummary[]): string {
  if (stage.id !== 'reunioes') return statusLabel[stage.status];
  return stageMark(stage, stages) === 'feito' ? 'Feita' : '';
}

/** Os arcos do anel, um por etapa. `atual` é a primeira que falta, só no projeto aberto. */
export function ringStates(stages: readonly StageSummary[], open: boolean): ('feito' | 'esperando' | 'atual' | '')[] {
  const marks = stages.map((stage) => stageMark(stage, stages));
  const current = open ? marks.findIndex((mark) => mark !== 'feito') : -1;
  return marks.map((mark, i) => (mark === 'feito' ? 'feito' : mark === 'revisar' || mark === 'atualizar' ? 'esperando' : i === current ? 'atual' : ''));
}

/** O que o agente faz numa etapa quando a anterior é aprovada; `null` quando o documento dela está em dia. */
export function pendingWork(stage: StageSummary | undefined): 'gera' | 'atualiza' | null {
  if (stage?.status === 'nao-iniciada') return 'gera';
  return stage?.status === 'desatualizada' || (stage?.status === 'esperando-voce' && stage.behind) ? 'atualiza' : null;
}

export type StandingGroup = 'espera' | 'andamento' | 'concluido';

/** Onde o projeto está e o que fazer: o grupo na tela, a frase, a etapa citada e o botão que a abre. */
export interface Standing {
  group: StandingGroup;
  stage: StageSummary | null;
  phrase: string;
  action: 'Revisar' | 'Atualizar' | null;
}

/** Como cada etapa entra numa frase, com o artigo. */
const WITH_ARTICLE: Record<StageId, string> = {
  reunioes: 'a reunião',
  ata: 'a ata',
  requisitos: 'os requisitos',
  arquitetura: 'a arquitetura',
  roadmap: 'o roadmap',
};

/**
 * A Reunião não tem aprovação, então não conta para o que falta.
 */
export function standing(stages: StageSummary[]): Standing {
  const waiting = stages.find((s) => needsYou(s.status));
  if (waiting) {
    const action = waiting.status === 'desatualizada' ? 'Atualizar' : 'Revisar';
    const named = action === 'Revisar' ? waiting.id === 'roadmap' ? 'roadmap' : waiting.label.toLowerCase() : WITH_ARTICLE[waiting.id];
    return { group: 'espera', stage: waiting, phrase: `${action} ${named}`, action };
  }
  const next = stages.find((s) => s.id !== 'reunioes' && s.status !== 'aprovada');
  if (!next) return { group: 'concluido', stage: null, phrase: 'Concluído', action: null };
  const phrase = next.status === 'rodando' ? `${next.label} em andamento` : `${next.id === 'requisitos' ? 'Faltam' : 'Falta'} ${WITH_ARTICLE[next.id]}`;
  return { group: 'andamento', stage: next, phrase, action: null };
}

/** Onde o projeto abre: na etapa que a frase cita. Sem a ata, na Reunião, que é de onde ela sai. */
export function landingStage(stages: StageSummary[]): StageId {
  const { group, stage } = standing(stages);
  return stage && !(stage.id === 'ata' && group === 'andamento') ? stage.id : 'reunioes';
}

const GROUP_LABELS: Record<StandingGroup, string> = { espera: 'Esperando você', andamento: 'Em andamento', concluido: 'Concluídos' };

export interface ProjectGroup {
  id: StandingGroup;
  label: string;
  projects: ProjectSummary[];
}

/** Quem espera você vem antes; dentro de cada grupo, a ordem de sempre. Um grupo só não precisa de nome próprio. */
export function groupProjects(projects: readonly ProjectSummary[]): ProjectGroup[] {
  const groups = (Object.keys(GROUP_LABELS) as StandingGroup[])
    .map((id) => ({ id, label: GROUP_LABELS[id], projects: projects.filter((p) => standing(p.stages).group === id) }))
    .filter((group) => group.projects.length);
  return groups.length === 1 && groups[0]!.id !== 'espera' ? [{ ...groups[0]!, label: 'Projetos' }] : groups;
}

export function progressLabel(project: ProjectSummary): string {
  return standing(project.stages).phrase;
}

/** Tira o prefixo que o Electron põe nos erros do IPC e deixa só a mensagem. */
export function errorMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, '');
}

/** Tamanho em KB, MB ou GB, com uma casa: "1,4 GB". */
export function formatBytes(bytes: number): string {
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${units[unit]}`;
}

const MONTHS = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
const pad = (n: number) => String(n).padStart(2, '0');

/** O dia, perto de hoje em palavras: "hoje", "ontem", "17 de dez." e, de outro ano, "17 de dez. de 2025". */
export function humanDay(date: Date, now = new Date()): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(now) - day(date)) / 86_400_000);
  if (diff === 0) return 'hoje';
  if (diff === 1) return 'ontem';
  const short = `${date.getDate()} de ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? short : `${short} de ${date.getFullYear()}`;
}

/** Dia e hora, como a pessoa diria: "hoje, 23:58", "ontem, 14:30", "17 de dez., 09:05". */
export function humanDate(date: Date, now = new Date()): string {
  return `${humanDay(date, now)}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Uma data ISO em `humanDate`; o que não for data volta como veio. */
export function formatDate(iso: string, now = new Date()): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : humanDate(date, now);
}

/** O id de reunião é a pasta dela: `2026-12-17-2358`, com `-2` se duas começaram no mesmo minuto. */
const MEETING_ID = /^(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(?:-\d+)?$/;

/** A hora em que a reunião começou, lida do id; null se o id não tem esse formato. */
export function meetingStart(id: string): Date | null {
  const match = MEETING_ID.exec(id);
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number);
  return new Date(y!, mo! - 1, d, h, mi);
}

/** O nome da reunião na tela: "hoje, 23:58", e "hoje, 23:58 (2)" para a segunda do mesmo minuto. */
export function meetingName(id: string, now = new Date()): string {
  const start = meetingStart(id);
  if (!start) return id;
  const copy = /-(\d+)$/.exec(id.slice(15))?.[1];
  return humanDate(start, now) + (copy ? ` (${copy})` : '');
}

/** Troca os ids de reunião no meio de um texto: "Notas da reunião 2026-12-17-2358" → "Notas da reunião de hoje, 23:58". */
export function humanizeMeetingIds(text: string, now = new Date()): string {
  return text.replace(/(reunião )?\b\d{4}-\d{2}-\d{2}-\d{4}(?:-\d+)?\b/g, (found: string, prefix?: string) => {
    const id = prefix ? found.slice(prefix.length) : found;
    const name = meetingName(id, now);
    return prefix ? `${prefix}de ${name}` : name;
  });
}

const FILE_NAMES: Record<string, string> = { 'notas.md': 'Notas', 'transcricao.md': 'Transcrição', 'README.md': 'Índice', 'AGENTS.md': 'AGENTS.md' };

/**
 * O arquivo de uma etapa como a pessoa reconhece: `2026-12-17-2358/notas.md` vira "Notas · hoje, 23:58"
 * e `requisitos.md` vira "Requisitos". O caminho continua no title de quem mostra.
 */
export function documentLabel(path: string, now = new Date()): string {
  const parts = path.split('/');
  const file = parts.at(-1) ?? path;
  const stem = file.replace(/\.md$/, '');
  // A ata de uma reunião (`2026-12-17-2358.md`): o nome é a própria reunião.
  if (parts.length === 1 && meetingStart(stem)) return meetingName(stem, now);
  const adr = /^adr\/(\d{4})-(.+)\.md$/.exec(path);
  if (adr) return `ADR ${adr[1]}: ${adr[2]!.replace(/-/g, ' ')}`;
  if (path === 'adr/README.md') return 'Índice das ADRs';
  const phase = /^fase-(\d+)-(.+)$/.exec(stem);
  if (phase) return `Fase ${phase[1]}: ${phase[2]!.replace(/-/g, ' ')}`;
  const name = FILE_NAMES[file] ?? capitalize(stem.replace(/[-_]+/g, ' '));
  const folder = parts.length > 1 ? parts.at(-2)! : null;
  if (!folder) return name;
  return `${name} · ${meetingStart(folder) ? meetingName(folder, now) : folder}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
