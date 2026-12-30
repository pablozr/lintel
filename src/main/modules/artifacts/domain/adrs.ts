import { z } from 'zod';
import type { AdrOrigin, AdrState, Architecture, ProjectAdr, RoadmapMode } from '../../../../shared/contracts';
import { repeatedRules, rulesField, rulesMarkdown, type DependencyRule } from './dependency-rules';
import { originRef, quoteLookup, type QuoteLookup, type MeetingSegments, type RequirementItem, type Requirements } from './requirements';
import { fileSlug } from './slug';
import { ids, readYaml, text } from './yaml-source';

/** As ADRs do projeto como dados: o agente escreve o yaml, e os `.md` no modelo do repositório saem daqui. */
export const ADR_FOLDER = 'adr';
export const ADR_FILES = { source: 'adr/adrs.yaml', index: 'adr/README.md' } as const;

/** O que o app escreveu e pode reescrever ou apagar; um arquivo sem esta marca é da pessoa. */
export const GENERATED = '_Gerado pelo Lintel';

export interface Adr {
  number: string;
  title: string;
  state: AdrState;
  replacedBy: string | null;
  date: string;
  decisions: string[];
  context: string;
  decision: string;
  alternatives: { option: string; rejected: string }[];
  consequences: string[];
  rules: DependencyRule[];
}

export interface AdrSet {
  mode: RoadmapMode;
  adrs: Adr[];
}

export const modeField = z.enum(['rapido', 'completo'], 'use rapido ou completo');
/** O YAML lê `0001` sem aspas como o número 1. */
export const adrNumber = (what: string) =>
  z
    .union([z.string(), z.number()], `falta ${what}`)
    .transform((value) => String(value).trim().padStart(4, '0'))
    .refine((value) => /^\d{4}$/.test(value), `${what} precisa ser como "0001"`);

const ADRS = z.object(
  {
    modo: modeField,
    adrs: z
      .array(
        z.object({
          numero: adrNumber('numero'),
          titulo: text('titulo'),
          estado: z.enum(['proposta', 'aceita', 'substituida'], 'estado precisa ser proposta, aceita ou substituida'),
          substituida_por: adrNumber('substituida_por').nullish(),
          data: text('data').regex(/^\d{4}-\d{2}-\d{2}$/, 'a data precisa ser como 2026-12-31'),
          decisoes: ids('decisoes').min(1, 'cite ao menos uma decisão da arquitetura'),
          contexto: text('contexto'),
          decisao: text('decisao'),
          alternativas: z
            .array(z.object({ opcao: text('opcao'), porque: text('porque') }), 'falta a lista alternativas')
            .min(1, 'cite ao menos uma alternativa'),
          consequencias: z.array(text('o texto da consequência'), 'falta a lista consequencias').min(1, 'cite ao menos uma consequência'),
          regras: rulesField,
        }),
        'falta a lista adrs',
      )
      .min(1, 'nenhuma ADR'),
  },
  'o arquivo precisa ser um mapa com modo e adrs',
);

export function readAdrs(source: string): { set: AdrSet | null; errors: string[] } {
  const { data, errors } = readYaml('adrs.yaml', source, ADRS);
  if (!data) return { set: null, errors };
  return {
    errors: [],
    set: {
      mode: data.modo,
      adrs: data.adrs.map((a) => ({
        number: a.numero,
        title: a.titulo.replace(/\s+/g, ' '),
        state: a.estado,
        replacedBy: a.substituida_por ?? null,
        date: a.data,
        decisions: a.decisoes,
        context: a.contexto,
        decision: a.decisao,
        alternatives: a.alternativas.map((x) => ({ option: x.opcao, rejected: x.porque })),
        consequences: a.consequencias,
        rules: a.regras,
      })),
    },
  };
}

/** As ADRs contra a arquitetura: toda decisão tem a sua ADR, e nenhuma ADR cita o que não existe. */
export function checkAdrs({ mode, adrs }: AdrSet, architecture: Architecture | null): string[] {
  const problems: string[] = [];
  const known = new Set(adrs.map((a) => a.number));
  const seen = new Set<string>();
  const decisions = architecture ? new Set(architecture.decisions.map((d) => d.id)) : null;
  const owner = new Map<string, string>();
  for (const adr of adrs) {
    const add = (message: string) => problems.push(`ADR ${adr.number}: ${message}`);
    if (seen.has(adr.number)) add('número repetido.');
    seen.add(adr.number);
    for (const { from, forbidden } of repeatedRules(adr.rules)) add(`regra repetida: ${from} e ${forbidden}.`);
    if (adr.state === 'substituida') {
      if (!adr.replacedBy) add('substituída, mas sem substituida_por.');
      else if (adr.replacedBy === adr.number) add('não pode substituir a si mesma.');
      else if (!known.has(adr.replacedBy)) add(`substituída pela ${adr.replacedBy}, que não existe.`);
      // A decisão antiga pode nem existir mais na arquitetura.
      continue;
    }
    if (adr.replacedBy) add('tem substituida_por, mas o estado não é substituida.');
    if (mode === 'completo' && adr.decisions.length > 1) add('no modo completo, cada ADR registra uma decisão só.');
    for (const id of adr.decisions) {
      if (decisions && !decisions.has(id)) add(`cita a decisão ${id}, que não existe em decisoes.yaml.`);
      const other = owner.get(id);
      if (other && other !== adr.number) add(`a decisão ${id} já está na ADR ${other}. Se a decisão mudou, marque a antiga como substituida.`);
      owner.set(id, adr.number);
    }
  }
  for (const id of decisions ?? []) if (!owner.has(id)) problems.push(`${id}: nenhuma ADR registra esta decisão.`);
  return problems;
}

export function adrPath(adr: Pick<Adr, 'number' | 'title'>): string {
  return `${ADR_FOLDER}/${adr.number}-${fileSlug(adr.title) || 'adr'}.md`;
}

/** Percorre as decisões na ordem da arquitetura, mesmo que a ADR as cite em outra ordem. */
export function prepareAdrTraces(adrs: readonly Adr[], architecture: Architecture | null, items: ReadonlyMap<string, RequirementItem>) {
  const byDecision = new Map<string, Set<string>[]>();
  const entries = adrs.map((adr) => {
    const cited = new Set<string>();
    for (const id of new Set(adr.decisions)) {
      const targets = byDecision.get(id);
      if (targets) targets.push(cited);
      else byDecision.set(id, [cited]);
    }
    return { adr, cited };
  });
  for (const decision of architecture?.decisions ?? []) {
    for (const cited of byDecision.get(decision.id) ?? []) {
      for (const id of decision.requirements) cited.add(id);
    }
  }

  const names = new Set<string>();
  for (const { cited } of entries) {
    for (const id of cited) {
      const origin = items.get(id)?.origin;
      if (origin) names.add(origin.meeting);
    }
  }
  return {
    names,
    withQuotes(meetings: MeetingSegments): ProjectAdr[] {
      const lookup = quoteLookup(meetings);
      return entries.map(({ adr, cited }) => traceAdr(adr, cited, items, lookup));
    },
  };
}

/** De cada ADR à fala: os requisitos das decisões e a origem de cada um (ADR-0016). */
function traceAdr(adr: Adr, cited: Set<string>, items: ReadonlyMap<string, RequirementItem>, lookup: QuoteLookup): ProjectAdr {
  const origins = [...cited].flatMap((id): AdrOrigin[] => {
    const item = items.get(id);
    if (!item) return [];
    const segment = item.origin && lookup(item.origin);
    return [
      {
        requirement: id,
        text: item.text,
        speech: item.origin && segment ? { meeting: item.origin.meeting, time: item.origin.time, speaker: segment.speaker, quote: segment.text.trim() } : null,
      },
    ];
  });
  return {
    number: adr.number,
    title: adr.title,
    state: adr.state,
    replacedBy: adr.replacedBy,
    decisions: adr.decisions,
    context: adr.context,
    decision: adr.decision,
    alternatives: adr.alternatives,
    consequences: adr.consequences,
    rules: adr.rules,
    path: adrPath(adr),
    origins,
  };
}

export function requirementItems(requirements: Requirements | null): Map<string, RequirementItem> {
  const all = requirements ? [...requirements.functional, ...requirements.nonFunctional, ...requirements.rules] : [];
  return new Map(all.filter((r) => r.id).map((r) => [r.id, r]));
}

/** A ADR em Markdown, no modelo de `docs/adr/README.md` deste repositório, mais a origem na reunião. */
export function adrMarkdown(adr: Adr, trace: ProjectAdr, paths: ReadonlyMap<string, string>): string {
  const out = [
    `# ${adr.number}. ${adr.title}`,
    '',
    `Estado: ${stateLabel(adr, paths)}  `,
    `Data: ${adr.date}`,
    '',
    '## Contexto',
    '',
    adr.context,
    '',
    '## Decisão',
    '',
    adr.decision,
    '',
    '## Alternativas consideradas',
    '',
    ...adr.alternatives.map((a) => `- ${oneLine(a.option)}: ${oneLine(a.rejected)}`),
    '',
    '## Consequências',
    '',
    ...adr.consequences.map((c) => `- ${oneLine(c)}`),
    '',
    ...rulesMarkdown(adr),
    '## Origem',
    '',
    `${adr.decisions.length === 1 ? 'Decisão' : 'Decisões'} ${adr.decisions.join(', ')} da arquitetura.`,
    '',
  ];
  for (const origin of trace.origins) {
    out.push(`**${origin.requirement}.** ${oneLine(origin.text)}`, '');
    if (origin.speech) {
      const { meeting, time, speaker, quote } = origin.speech;
      out.push(`> ${speaker}: "${oneLine(quote)}"`, '', `${originRef({ meeting, time, speaker })}`, '');
    } else out.push('Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.', '');
  }
  out.push(`${GENERATED} de adrs.yaml._`, '');
  return out.join('\n');
}

export function adrIndexMarkdown(adrs: readonly Adr[]): string {
  const paths = adrPaths(adrs);
  return [
    '# ADRs',
    '',
    'Uma ADR registra uma decisão que custa caro mudar. Uma ADR aceita não é editada: se a decisão mudar, uma ADR nova **substitui** a antiga.',
    '',
    ...adrs.map((a) => `- [${a.number}](${fileName(adrPath(a))}). ${a.title} (${stateLabel(a, paths)})`),
    '',
    `${GENERATED} de adrs.yaml._`,
    '',
  ].join('\n');
}

export function adrPaths(adrs: readonly Adr[]): Map<string, string> {
  return new Map(adrs.map((a) => [a.number, adrPath(a)]));
}

function stateLabel(adr: Adr, paths: ReadonlyMap<string, string>): string {
  if (adr.state !== 'substituida') return adr.state;
  const path = adr.replacedBy && paths.get(adr.replacedBy);
  return path ? `substituída por [${adr.replacedBy}](${fileName(path)})` : 'substituída';
}

export function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/** Texto de agente num item de lista: uma quebra de linha no meio desmontaria o documento. */
export function oneLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}
