import { parse } from 'yaml';

/**
 * Os requisitos do projeto (ADR-0016). A fonte é `requisitos/requisitos.yaml`, escrita pelo agente;
 * o `requisitos.md` sai daqui, e a checagem diz o que o yaml deixa a desejar.
 */

export const REQUIREMENTS_FILES = {
  source: 'requisitos/requisitos.yaml',
  document: 'requisitos/requisitos.md',
  review: 'requisitos/revisao.md',
} as const;

/** De onde o item saiu: a reunião, o tempo (`mm:ss`) e quem falou. */
export interface Origin {
  meeting: string;
  time: string;
  speaker: string;
}

export interface RequirementItem {
  id: string;
  text: string;
  criteria: string[];
  origin: Origin | null;
  /** Sem fala que o sustente: o item depende de uma pergunta em aberto. */
  inferred: boolean;
}

export interface OpenQuestion {
  id: string;
  question: string;
  /** Os IDs dos itens que dependem da resposta. */
  about: string[];
  origin: Origin | null;
  /** Há uma `origem`, mas incompleta: `origin` fica null. */
  brokenOrigin?: true;
}

/** Um item que saiu: o registro fica para sempre e impede reaproveitar o ID (ADR-0037). */
export interface RemovedItem {
  id: string;
  reason: string;
  /** A fala que tirou o item. */
  origin: Origin | null;
}

export interface Requirements {
  project: string;
  functional: RequirementItem[];
  nonFunctional: RequirementItem[];
  rules: RequirementItem[];
  glossary: { term: string; definition: string }[];
  questions: OpenQuestion[];
  removed: RemovedItem[];
}

/** Uma fala da transcrição, como os requisitos citam. */
export interface QuotedSegment {
  clock: string;
  speaker: string;
  text: string;
}

/** As falas de cada reunião do projeto que tem transcrição. */
export type MeetingSegments = ReadonlyMap<string, readonly QuotedSegment[]>;

export type QuoteLookup = (origin: Origin) => QuotedSegment | undefined;

/** Índice local à checagem ou geração. Poucas citações não pagam o custo de montar um mapa. */
export function quoteLookup(meetings: MeetingSegments): QuoteLookup {
  const indexes = new Map<string, { requests: number; byTime?: Map<string, QuotedSegment> }>();
  return ({ meeting, time }: Origin): QuotedSegment | undefined => {
    const segments = meetings.get(meeting);
    if (!segments) return undefined;
    let index = indexes.get(meeting);
    if (!index) {
      index = { requests: 0 };
      indexes.set(meeting, index);
    }
    index.requests++;
    if (index.requests <= 8) return segments.find((segment) => segment.clock === time);
    if (!index.byTime) {
      index.byTime = new Map();
      // Como em find(), se duas falas começarem no mesmo segundo, vale a primeira.
      for (const segment of segments) {
        if (!index.byTime.has(segment.clock)) index.byTime.set(segment.clock, segment);
      }
    }
    return index.byTime.get(time);
  };
}

export interface RequirementProblem {
  /** O item com problema, ou null para o arquivo todo. */
  id: string | null;
  message: string;
}

export const SECTIONS = [
  { key: 'funcionais', field: 'functional', prefix: 'RF', title: 'Requisitos funcionais' },
  { key: 'nao_funcionais', field: 'nonFunctional', prefix: 'RNF', title: 'Requisitos não funcionais' },
  { key: 'regras', field: 'rules', prefix: 'RN', title: 'Regras de negócio' },
] as const;

/**
 * Os cinco padrões EARS da ADR-0016, em português: ubíquo, evento, estado, indesejado e opcional.
 * Confere a forma da frase, não se ela faz sentido.
 */
const EARS = [
  /^o sistema deve\s/i,
  /^quando\s.+,\s*o sistema deve\s/i,
  /^enquanto\s.+,\s*o sistema deve\s/i,
  /^se\s.+,\s*(então\s+)?o sistema deve\s/i,
  /^onde\s.+,\s*o sistema deve\s/i,
];

export function isEars(text: string): boolean {
  return EARS.some((pattern) => pattern.test(text.trim()));
}

export interface RequirementsReading {
  requirements: Requirements | null;
  error: string | null;
  /** O arquivo tem a lista `perguntas`, mesmo vazia. */
  listsQuestions: boolean;
}

/** As últimas leituras, pelo texto inteiro: a atual e a aprovada, de dois projetos. */
const readings = new Map<string, RequirementsReading>();
const MAX_READINGS = 4;

/**
 * Lê o yaml. Campo que falta vira vazio, para a checagem apontar em vez de o arquivo todo cair.
 * As seções da etapa leem o mesmo texto ao abrir: ele é analisado uma vez, e o resultado, dividido
 * entre elas, vem congelado.
 */
export function readRequirements(source: string): RequirementsReading {
  const known = readings.get(source);
  if (known) return known;
  const reading = deepFreeze(parseRequirements(source));
  readings.set(source, reading);
  if (readings.size > MAX_READINGS) readings.delete(readings.keys().next().value!);
  return reading;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(deepFreeze);
  return value;
}

function parseRequirements(source: string): RequirementsReading {
  let data: unknown;
  try {
    data = parse(source);
  } catch (error) {
    return { requirements: null, error: `O requisitos.yaml não é um YAML válido: ${(error as Error).message.split('\n')[0]}`, listsQuestions: false };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data))
    return { requirements: null, error: 'O requisitos.yaml precisa ser um mapa com as seções funcionais, nao_funcionais, regras, glossario e perguntas.', listsQuestions: false };
  const raw = data as Record<string, unknown>;
  const requirements: Requirements = {
    project: text(raw['projeto']),
    functional: [],
    nonFunctional: [],
    rules: [],
    glossary: list(raw['glossario']).map((g) => ({ term: text(field(g, 'termo')), definition: text(field(g, 'definicao')) })),
    questions: list(raw['perguntas']).map((q) => ({
      id: text(field(q, 'id')),
      question: text(field(q, 'pergunta')),
      about: list(field(q, 'sobre')).map(text).filter(Boolean),
      origin: origin(field(q, 'origem')),
      ...(field(q, 'origem') != null && !origin(field(q, 'origem')) && { brokenOrigin: true as const }),
    })),
    removed: list(raw['removidos']).map((r) => ({
      id: text(field(r, 'id')),
      reason: text(field(r, 'motivo')),
      origin: origin(field(r, 'origem')),
    })),
  };
  for (const section of SECTIONS)
    requirements[section.field] = list(raw[section.key]).map((item) => ({
      id: text(field(item, 'id')),
      text: text(field(item, 'texto')),
      criteria: list(field(item, 'criterios')).map(text).filter(Boolean),
      origin: origin(field(item, 'origem')),
      inferred: field(item, 'inferido') === true,
    }));
  return { requirements, error: null, listsQuestions: Array.isArray(raw['perguntas']) };
}

/**
 * O que a checagem determinística acha (ADR-0016): ID fora do padrão ou repetido, funcional fora
 * do EARS, item sem critério de aceite, origem que não existe na transcrição e item inferido sem
 * pergunta em aberto. Também o item retirado sem motivo ou sem fala, ou que continua na lista (ADR-0037).
 */
export function checkRequirements(requirements: Requirements, meetings: MeetingSegments): RequirementProblem[] {
  const lookup = quoteLookup(meetings);
  const problems: RequirementProblem[] = [];
  const seen = new Set<string>();
  const asked = new Set(requirements.questions.flatMap((q) => q.about));
  for (const section of SECTIONS) {
    for (const item of requirements[section.field]) {
      const id = item.id || null;
      const add = (message: string) => problems.push({ id, message });
      if (!new RegExp(`^${section.prefix}-\\d{2,}$`).test(item.id))
        add(`ID "${item.id}" fora do padrão ${section.prefix}-01 em ${section.title.toLowerCase()}.`);
      else if (seen.has(item.id)) add('ID repetido.');
      seen.add(item.id);
      if (!item.text) add('Sem texto.');
      else if (section.field === 'functional' && !isEars(item.text))
        add('Não segue um padrão EARS ("O sistema deve…", "Quando…, o sistema deve…", "Enquanto…", "Se…, então…", "Onde…").');
      if (!item.criteria.length) add('Sem critério de aceite.');
      if (item.origin) {
        const problem = originProblem(item.origin, meetings, lookup);
        if (problem) add(problem);
      } else if (!item.inferred) add('Sem origem. Cite a fala (reunião, tempo e falante) ou marque inferido: true com uma pergunta em aberto.');
      else if (!asked.has(item.id)) add('Inferido, mas nenhuma pergunta em aberto cita este ID.');
    }
  }
  for (const question of requirements.questions) {
    const add = (message: string) => problems.push({ id: question.id || null, message });
    if (!question.question) add('Pergunta em aberto sem texto.');
    for (const id of question.about) if (!seen.has(id)) add(`Pergunta cita ${id}, que não existe.`);
    if (question.origin) {
      const problem = originProblem(question.origin, meetings, lookup);
      if (problem) add(problem);
    }
  }
  for (const removed of requirements.removed) {
    const add = (message: string) => problems.push({ id: removed.id || null, message });
    if (!removed.id) add('Item em removidos sem ID.');
    else if (seen.has(removed.id)) add('Está em removidos, mas ainda existe como item. ID de item retirado não é reaproveitado.');
    if (!removed.reason) add('Retirado sem motivo.');
    const problem = removed.origin ? originProblem(removed.origin, meetings, lookup) : 'Retirado sem origem. Cite a fala que tirou o item.';
    if (problem) add(problem);
  }
  return problems;
}

export function originProblem(origin: Origin, meetings: MeetingSegments, lookup?: QuoteLookup): string | null {
  if (!meetings.has(origin.meeting)) return `Origem na reunião "${origin.meeting}", que não existe ou não tem transcrição.`;
  const segment = lookup ? lookup(origin) : quotedSegment(origin, meetings);
  if (!segment) return `Origem em ${origin.time}, que não é o começo de nenhuma fala da reunião ${origin.meeting}.`;
  if (origin.speaker && normalize(origin.speaker) !== normalize(segment.speaker))
    return `Origem diz que ${origin.speaker} falou em ${origin.time}, mas a fala é de ${segment.speaker}.`;
  return null;
}

/** O `requisitos.md`, gerado do yaml: cada item com critérios, origem e a fala citada. */
export function requirementsMarkdown(requirements: Requirements, meetings: MeetingSegments): string {
  const lookup = quoteLookup(meetings);
  const title = requirements.project ? `Requisitos de ${requirements.project}` : 'Requisitos';
  const out: string[] = [`# ${title}`, '', '_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._'];
  for (const section of SECTIONS) {
    out.push('', `## ${section.title}`, '');
    const items = requirements[section.field];
    if (!items.length) out.push('Nenhum.');
    for (const item of items) {
      out.push(`### ${item.id}`, '', item.text || '_Sem texto._', '');
      if (item.criteria.length) out.push('**Critérios de aceite**', '', ...item.criteria.map((c) => `- ${c}`), '');
      out.push(...originLines(item.origin, item.inferred, lookup), '');
    }
  }
  out.push('', '## Glossário', '');
  if (!requirements.glossary.length) out.push('Nenhum termo.');
  for (const entry of requirements.glossary) out.push(`- **${entry.term}**: ${entry.definition}`);
  out.push('', '## Perguntas em aberto', '');
  if (!requirements.questions.length) out.push('Nenhuma.');
  for (const question of requirements.questions) {
    out.push(`- **${question.id}.** ${questionText(question)}`);
  }
  if (requirements.removed.length) out.push('', '## Itens retirados', '');
  for (const removed of requirements.removed)
    out.push(`- **${removed.id}.** ${removed.reason}${removed.origin ? ` ${originRef(removed.origin)}` : ''}`);
  return out.join('\n').replace(/\n{3,}/g, '\n\n') + '\n';
}

/** A fala que a origem cita, ou undefined se ela não existe na transcrição. */
export function quotedSegment(origin: Origin, meetings: MeetingSegments): QuotedSegment | undefined {
  return meetings.get(origin.meeting)?.find((s) => s.clock === origin.time);
}

function originLines(origin: Origin | null, inferred: boolean, lookup: QuoteLookup): string[] {
  if (!origin) return [inferred ? '**Origem:** inferido, ver as perguntas em aberto.' : '**Origem:** não informada.'];
  const segment = lookup(origin);
  const lines = [`**Origem:** ${originRef(origin)}`];
  if (segment) lines.push('', `> ${segment.speaker}: "${segment.text.trim()}"`);
  return lines;
}

export function questionText(question: OpenQuestion): string {
  const about = question.about.length ? ` (sobre ${question.about.join(', ')})` : '';
  const when = question.origin ? ` ${originRef(question.origin)}` : '';
  return question.question + about + when;
}

/** `Marina, reunião 2026-12-10-1400` seguido do tempo em código, que a tela transforma em botão. */
export function originRef(origin: Origin): string {
  const who = origin.speaker ? `${origin.speaker}, ` : '';
  return `${who}reunião ${origin.meeting} \`${origin.time}\``;
}

/**
 * Quantos problemas a revisão (`revisao.md`, do revisor) lista: os itens da seção "Problemas".
 * "Nenhum." ou a seção vazia contam zero.
 */
export function countReviewFindings(review: string): number {
  const lines = review.replace(/\r\n?/g, '\n').split('\n');
  const start = lines.findIndex((l) => /^##\s+problemas\b/i.test(l.trim()));
  if (start < 0) return 0;
  let count = 0;
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,2}\s/.test(line.trim())) break;
    if (/^\s*[-*]\s+\S/.test(line) && !/^\s*[-*]\s+nenhum/i.test(line)) count++;
  }
  return count;
}

export function origin(value: unknown): Origin | null {
  if (!value || typeof value !== 'object') return null;
  const meeting = text(field(value, 'reuniao'));
  const time = clock(field(value, 't'));
  if (!meeting || !time) return null;
  return { meeting, time, speaker: text(field(value, 'falante')) };
}

/** O YAML lê `12:04` sem aspas como número sexagesimal em alguns parsers; aqui ele chega como texto ou número. */
function clock(value: unknown): string {
  if (typeof value === 'number') {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(Math.floor(value / 60))}:${pad(value % 60)}`;
  }
  return text(value);
}

function field(value: unknown, key: string): unknown {
  return value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
}

function normalize(name: string): string {
  return name.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
}
