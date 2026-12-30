import { parse, stringify } from 'yaml';
import { z } from 'zod';
import type { AgendaItemView, AgendaKind, AgendaOrigin } from '../../../../shared/contracts';
import { gapKey } from './coverage';
import { quoteLookup, readRequirements, type MeetingSegments, type OpenQuestion, type Origin, type Requirements } from './requirements';
import { readYaml, text } from './yaml-source';

/**
 * A pauta da próxima reunião (ADR-0043): uma foto do que estava em aberto, montada só com o que já
 * está nos arquivos. Fica em `projeto/`, fora das etapas, para não derrubar aprovação nenhuma.
 */
export const AGENDA_FILE = 'projeto/pauta.yaml';

/** A pauta cabe numa página. O que passa daqui fica guardado, para não se perder ao remontar. */
export const AGENDA_LIMIT = 15;

const KINDS: readonly AgendaKind[] = ['pergunta', 'pendencia', 'fala'];

/** `calculado`: a situação sai dos arquivos. Os outros dois são a marca da pessoa, que vence. */
type Mark = 'calculado' | 'resolvido' | 'aberto';

export interface AgendaItem {
  kind: AgendaKind;
  key: string;
  text: string;
  /** `time` null: o item é de uma reunião, mas sem fala apontada. */
  origin: { meeting: string; time: string | null; speaker: string | null } | null;
  mark: Mark;
  /** Só nas falas: quantos itens já a citavam quando ela entrou. */
  citations: number;
}

export interface Agenda {
  date: string;
  /** A reunião com transcrição mais nova quando a pauta foi montada. */
  lastMeeting: string | null;
  items: AgendaItem[];
  left: AgendaItem[];
  /** As falas que os arquivos deram por resolvidas. Se eles voltarem atrás, a fala volta à pauta. */
  settled: AgendaItem[];
  /** Chaves do que a pessoa marcou como resolvido: a mesma fonte não traz o item de volta. */
  resolved: string[];
}

/** O que os arquivos dizem agora. Null: não deu para saber. */
export interface AgendaFacts {
  questions: ReadonlySet<string> | null;
  /** Falso: há entrada em `perguntas` que não deu para ler, então a que falta pode ser ela. */
  allQuestionsRead: boolean;
  citations: ReadonlyMap<string, number> | null;
  dismissed: ReadonlySet<string> | null;
}

const ORIGIN = z.object({ reuniao: z.string(), t: z.string().optional(), falante: z.string().optional() }).nullable().default(null);

const ITEM = z.object({
  tipo: z.enum(['pergunta', 'pendencia', 'fala'], 'o tipo é pergunta, pendencia ou fala'),
  chave: text('chave'),
  texto: text('texto'),
  origem: ORIGIN,
  estado: z.enum(['calculado', 'resolvido', 'aberto'], 'o estado é calculado, resolvido ou aberto').default('calculado'),
  citacoes: z.number().default(0),
});

const AGENDA = z.object(
  {
    data: text('data'),
    ultima_reuniao: z.string().nullable().default(null),
    itens: z.array(ITEM, 'falta a lista itens'),
    // O app sempre grava as três: sem uma delas o arquivo foi cortado, e gravar por cima perderia itens.
    de_fora: z.array(ITEM, 'falta a lista de_fora'),
    falas_atendidas: z.array(ITEM, 'falta a lista falas_atendidas'),
    resolvidos: z.array(z.string(), 'falta a lista resolvidos'),
  },
  'o arquivo precisa ser um mapa com data e itens',
);

export function readAgenda(source: string): { agenda: Agenda | null; errors: string[] } {
  const { data, errors } = readYaml('pauta.yaml', source, AGENDA);
  if (!data) return { agenda: null, errors };
  const item = (i: z.infer<typeof ITEM>): AgendaItem => ({
    kind: i.tipo,
    key: i.chave,
    text: i.texto,
    origin: i.origem && { meeting: i.origem.reuniao, time: i.origem.t ?? null, speaker: i.origem.falante ?? null },
    mark: i.estado,
    citations: i.citacoes,
  });
  return {
    agenda: {
      date: data.data,
      lastMeeting: data.ultima_reuniao,
      items: data.itens.map(item),
      left: data.de_fora.map(item),
      settled: data.falas_atendidas.map(item),
      resolved: data.resolvidos,
    },
    errors,
  };
}

export function agendaYaml(agenda: Agenda): string {
  const item = (i: AgendaItem) => ({
    tipo: i.kind,
    chave: i.key,
    texto: i.text,
    origem: i.origin && {
      reuniao: i.origin.meeting,
      ...(i.origin.time && { t: i.origin.time }),
      ...(i.origin.speaker && { falante: i.origin.speaker }),
    },
    estado: i.mark,
    ...(i.kind === 'fala' && { citacoes: i.citations }),
  });
  const file = {
    data: agenda.date,
    ultima_reuniao: agenda.lastMeeting,
    itens: agenda.items.map(item),
    de_fora: agenda.left.map(item),
    falas_atendidas: agenda.settled.map(item),
    resolvidos: agenda.resolved,
  };
  return `# A pauta da próxima reunião. O Lintel escreve este arquivo.\n${stringify(file)}`;
}

/**
 * As perguntas em aberto, ou null se não dá para ler o arquivo. `complete` só é verdadeiro com uma
 * lista em que toda entrada tem id e texto: uma pergunta mal escrita não pode passar por respondida.
 */
export function readQuestions(yaml: string | null): { requirements: Requirements; questions: OpenQuestion[]; complete: boolean } | null {
  if (yaml === null) return null;
  const { requirements } = readRequirements(yaml);
  if (!requirements) return null;
  const listed = (parse(yaml) as Record<string, unknown>)['perguntas'];
  const complete = Array.isArray(listed) && requirements.questions.every((q) => q.id && q.question);
  return { requirements, questions: requirements.questions.filter((q) => q.question), complete };
}

/** O id sozinho não basta: ele pode ser reaproveitado noutra pergunta. */
export function questionKey(question: Pick<OpenQuestion, 'id' | 'question'>): string {
  return `pergunta ${question.id} ${oneLine(question.question)}`;
}

export interface Pendency {
  text: string;
  time: string | null;
}

/** Os itens de `## Pendências` da ata. Linha fora do formato entra como está. */
export function readPendencies(ata: string): Pendency[] {
  const lines = ata.split(/\r?\n/);
  const start = lines.findIndex((line) => /^##\s+pend[êe]ncias\s*$/i.test(line.trim()));
  if (start < 0) return [];
  const entries: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,2}\s/.test(line)) break;
    const found = line.replace(/==/g, '').trimEnd();
    if (!found.trim()) continue;
    // Linha recuada é a continuação do item de cima.
    if (/^\s+(?![-*]\s)/.test(found) && entries.length) entries[entries.length - 1] += ` ${found.trim()}`;
    else entries.push(found.trim());
  }
  return entries
    .filter((entry) => !/^([-*]\s+)?nenhuma\.?$/i.test(entry))
    .map((entry) => {
      const item = /^[-*]\s+\*\*P\d+\.?\*\*\s*(.+)$/.exec(entry)?.[1];
      if (!item) return { text: entry.replace(/^[-*]\s+/, ''), time: null };
      const timed = /^(.*?)\s*`(\d{1,2}(?::\d{2}){1,2})`\.?$/.exec(item);
      return timed?.[1] ? { text: timed[1], time: timed[2]! } : { text: item, time: null };
    });
}

/** O que os arquivos de agora põem na pauta, na ordem dela. */
export function agendaSources(sources: {
  questions: readonly OpenQuestion[];
  ata: { meeting: string; text: string } | null;
  speeches: readonly { meeting: string; time: string; speaker: string; request: string }[];
  citations: ReadonlyMap<string, number> | null;
  meetings: MeetingSegments;
}): AgendaItem[] {
  const lookup = quoteLookup(sources.meetings);
  const heard = (origin: Origin | null): AgendaItem['origin'] => {
    const segment = origin && lookup(origin);
    return segment ? { meeting: origin.meeting, time: origin.time, speaker: segment.speaker } : null;
  };
  const item = (kind: AgendaKind, key: string, body: string, origin: AgendaItem['origin'], citations = 0): AgendaItem => ({
    kind,
    key,
    text: oneLine(body),
    origin,
    mark: 'calculado',
    citations,
  });
  const { ata } = sources;
  return [
    ...sources.questions.map((q) => item('pergunta', questionKey(q), q.question, heard(q.origin))),
    ...(ata ? readPendencies(ata.text) : []).map((p) => {
      const segment = p.time ? lookup({ meeting: ata!.meeting, time: p.time, speaker: '' }) : undefined;
      // A ata é da reunião, mesmo quando a linha não aponta uma fala que exista.
      const origin = { meeting: ata!.meeting, time: segment ? p.time : null, speaker: segment?.speaker ?? null };
      return item('pendencia', `pendencia ${ata!.meeting} ${oneLine(p.text)}`, p.text, origin);
    }),
    ...sources.speeches.map((s) =>
      item('fala', `fala ${gapKey(s)}`, s.request, heard(s), sources.citations?.get(gapKey(s)) ?? 0),
    ),
  ];
}

/** O que os arquivos dizem do item, sem olhar a marca da pessoa. Pendência não se confere por código. */
export function sourceStatus(item: AgendaItem, facts: AgendaFacts): 'aberto' | 'respondido' | 'resolvido' | 'desconhecido' {
  if (item.kind === 'pendencia') return 'aberto';
  if (item.kind === 'pergunta') {
    if (!facts.questions) return 'desconhecido';
    if (facts.questions.has(item.key)) return 'aberto';
    return facts.allQuestionsRead ? 'respondido' : 'desconhecido';
  }
  const key = item.key.slice('fala '.length);
  if (facts.dismissed?.has(key) || (facts.citations?.get(key) ?? 0) > item.citations) return 'resolvido';
  return facts.dismissed && facts.citations ? 'aberto' : 'desconhecido';
}

/** Monta a pauta: leva adiante o que segue em aberto, junta o que é novo e tira o resolvido. */
export function buildAgenda(previous: Agenda | null, found: readonly AgendaItem[], facts: AgendaFacts, date: string, lastMeeting: string | null): Agenda {
  const resolved = new Set(previous?.resolved);
  const carried: AgendaItem[] = [];
  const settled = (previous?.settled ?? []).filter((item) => sourceStatus(item, facts) !== 'aberto');
  const reopened = (previous?.settled ?? []).filter((item) => !settled.includes(item));
  // Resolvida à mão desde a última montagem, a pendência não volta por estar repetida na ata mais nova.
  const closed = new Set<string>();
  for (const item of previous ? [...previous.items, ...previous.left, ...reopened] : []) {
    const status = sourceStatus(item, facts);
    const done = item.mark === 'resolvido' || (item.mark === 'calculado' && (status === 'respondido' || status === 'resolvido'));
    if (!done) carried.push(item);
    // A pergunta que saiu do yaml não precisa de registro, e pode voltar.
    else if (item.mark === 'resolvido') {
      resolved.add(item.key);
      if (item.kind === 'pendencia') closed.add(item.text.toLowerCase());
    } else if (item.kind === 'fala') settled.push(item);
  }
  for (const item of found) if (item.kind === 'pendencia' && closed.has(item.text.toLowerCase())) resolved.add(item.key);

  const seen = new Set([...resolved, ...[...carried, ...settled].map((i) => i.key)]);
  const pendencies = new Set(carried.filter((i) => i.kind === 'pendencia').map((i) => i.text.toLowerCase()));
  const all = [...carried];
  for (const item of found) {
    if (seen.has(item.key) || (item.kind === 'pendencia' && pendencies.has(item.text.toLowerCase()))) continue;
    seen.add(item.key);
    if (item.kind === 'pendencia') pendencies.add(item.text.toLowerCase());
    all.push(item);
  }
  all.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
  // A origem gravada pode ter ficado velha ou vazia. Se o item foi lido agora apontando uma fala, vale
  // a de agora; sem fala, a gravada fica.
  // Repetida na ata, vale a primeira fala: o Map fica com o último par, por isso a ordem invertida.
  const heard = new Map(found.flatMap((i) => (i.origin?.time ? [[i.key, i.origin] as const] : [])).reverse());
  // A mesma pendência em outra ata tem outra chave. Quem está sem fala a acha pelo texto, como ali em cima.
  const said = new Map(found.flatMap((i) => (i.kind === 'pendencia' && i.origin?.time ? [[i.text.toLowerCase(), i.origin] as const] : [])).reverse());
  const sameText = (item: AgendaItem) => (item.kind === 'pendencia' && !item.origin?.time ? said.get(item.text.toLowerCase()) : undefined);
  const refresh = (item: AgendaItem) => ({ ...item, origin: heard.get(item.key) ?? sameText(item) ?? item.origin });
  const items = all.map(refresh);
  return { date, lastMeeting, items: items.slice(0, AGENDA_LIMIT), left: items.slice(AGENDA_LIMIT), settled: settled.map(refresh), resolved: [...resolved] };
}

/** A marca da pessoa num item. Null se ele não está na pauta. */
export function markAgenda(agenda: Agenda, key: string, done: boolean): Agenda | null {
  if (!agenda.items.some((i) => i.key === key)) return null;
  return { ...agenda, items: agenda.items.map((i) => (i.key === key ? { ...i, mark: done ? 'resolvido' : 'aberto' } : i)) };
}

/**
 * Os itens como a tela mostra. A situação calculada só vale com uma reunião mais nova que a da
 * pauta: sem ela, ninguém teve onde responder.
 */
export function agendaItems(agenda: Agenda, facts: AgendaFacts, meetings: MeetingSegments, newMeeting: boolean): AgendaItemView[] {
  const lookup = quoteLookup(meetings);
  return agenda.items.map((item) => {
    const { kind, key, origin, mark } = item;
    // O yaml pode ter sido editado: só vira botão de ouvir a fala que existe no disco.
    const segment = origin?.time ? lookup({ meeting: origin.meeting, time: origin.time, speaker: '' }) : undefined;
    const shown: AgendaOrigin | null = origin && { meeting: origin.meeting, time: segment ? origin.time : null, speaker: segment?.speaker ?? null };
    const status = mark === 'calculado' ? (newMeeting ? sourceStatus(item, facts) : 'aberto') : mark === 'resolvido' ? 'resolvido' : 'aberto';
    return { kind, key, text: item.text, origin: shown, status, manual: mark !== 'calculado' };
  });
}

const HEADINGS: Record<AgendaKind, string> = {
  pergunta: 'Perguntas em aberto',
  pendencia: 'Pendências',
  fala: 'Falas sem requisito',
};

export function isDone(item: Pick<AgendaItemView, 'status'>): boolean {
  return item.status === 'respondido' || item.status === 'resolvido';
}

/** O Markdown para colar no convite: só o que ainda está em aberto. */
export function agendaMarkdown(date: string, items: readonly AgendaItemView[], left: number): string {
  const open = items.filter((item) => !isDone(item));
  const sections = KINDS.flatMap((kind) => {
    const lines = open.filter((i) => i.kind === kind).map((i) => `- ${i.text} (${originLabel(i.origin)})`);
    return lines.length ? [`## ${HEADINGS[kind]}\n\n${lines.join('\n')}`] : [];
  });
  const rest = left ? [`${left === 1 ? '1 item ficou' : `${left} itens ficaram`} de fora desta pauta.`] : [];
  return `${[`# Pauta da próxima reunião`, `Montada em ${day(new Date(date))}.`, ...(sections.length ? sections : ['Nada em aberto.']), ...rest].join('\n\n')}\n`;
}

function originLabel(origin: AgendaOrigin | null): string {
  if (!origin) return 'sem fala de origem';
  const id = /^(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})/.exec(origin.meeting);
  const meeting = `reunião de ${id ? `${id[3]}/${id[2]}/${id[1]} ${id[4]}:${id[5]}` : origin.meeting}`;
  return origin.time ? `${meeting}, ${origin.time}` : `${meeting}, sem fala de origem`;
}

function day(date: Date): string {
  return Number.isNaN(date.getTime()) ? 'data desconhecida' : date.toLocaleDateString('pt-BR');
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}
