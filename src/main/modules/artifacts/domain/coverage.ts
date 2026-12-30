import { stringify } from 'yaml';
import { z } from 'zod';
import type { CoverageDecision, CoverageGap, CoverageView } from '../../../../shared/contracts';
import { origin, originProblem, quoteLookup, type QuoteLookup, type MeetingSegments, type Origin, type Requirements } from './requirements';
import { readYaml, text } from './yaml-source';

/**
 * O caminho de volta, da fala ao requisito (ADR-0036): o agente lista em `cobertura.yaml` as falas
 * com um pedido que nada atende. O que a pessoa decide fica fora da pasta da etapa, para que
 * descartar uma fala não derrube a aprovação dos requisitos.
 */
export const COVERAGE_FILES = {
  source: 'requisitos/cobertura.yaml',
  decisions: 'projeto/falas-sem-requisito.yaml',
} as const;

/** Uma fala e o que se pede nela, em uma frase. */
export interface Gap {
  origin: Origin;
  request: string;
}

export interface GapDecision extends Gap {
  decision: CoverageDecision;
  /** Quantos itens já citavam a fala na hora da decisão: um a mais quer dizer que o pedido foi atendido. */
  citations: number;
}

const ORIGIN = z.unknown().transform((value, context): Origin => {
  const found = origin(value);
  if (!found) context.addIssue({ code: 'custom', message: 'falta a origem, com reuniao, t e falante' });
  return found ?? z.NEVER;
});

const COVERAGE = z.object(
  { falas: z.array(z.object({ pedido: text('pedido'), origem: ORIGIN }), 'falta a lista falas (use [] se não houver)') },
  'o arquivo precisa ser um mapa com falas',
);

const DECISIONS = z.object(
  {
    falas: z.array(
      z.object({ pedido: text('pedido'), origem: ORIGIN, decisao: z.enum(['criar', 'nao'], 'a decisao é criar ou nao'), itens: z.number().default(0) }),
      'falta a lista falas',
    ),
  },
  'o arquivo precisa ser um mapa com falas',
);

export function readCoverage(source: string): { gaps: Gap[] | null; errors: string[] } {
  const { data, errors } = readYaml('cobertura.yaml', source, COVERAGE);
  return { gaps: data?.falas.map((f) => ({ request: f.pedido, origin: f.origem })) ?? null, errors };
}

export function readDecisions(source: string): { decisions: GapDecision[] | null; errors: string[] } {
  const { data, errors } = readYaml('falas-sem-requisito.yaml', source, DECISIONS);
  return {
    decisions: data?.falas.map((f) => ({ request: f.pedido, origin: f.origem, decision: f.decisao, citations: f.itens })) ?? null,
    errors,
  };
}

export function decisionsYaml(decisions: readonly GapDecision[]): string {
  const falas = [...decisions]
    .sort((a, b) => byTime(a.origin, b.origin))
    .map((d) => ({
      pedido: d.request,
      origem: { reuniao: d.origin.meeting, t: d.origin.time, falante: d.origin.speaker },
      decisao: d.decision,
      itens: d.citations,
    }));
  return `# O que a pessoa decidiu sobre as falas sem requisito. O Lintel escreve este arquivo.\n${stringify({ falas })}`;
}

/** Os ids de reunião ordenam pela hora. O sufixo das repetidas é número: `-10` vem depois de `-2`. */
export function compareMeetings(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true });
}

/** A fala é a chave: uma entrada por reunião e tempo. */
export function gapKey(origin: Pick<Origin, 'meeting' | 'time'>): string {
  return `${origin.meeting} ${origin.time}`;
}

/** Fala que não existe, com outro falante ou repetida. */
export function checkCoverage(gaps: readonly Gap[], meetings: MeetingSegments): string[] {
  const lookup = quoteLookup(meetings);
  const seen = new Set<string>();
  return gaps.flatMap((gap) => {
    const key = gapKey(gap.origin);
    const problem = originProblem(gap.origin, meetings, lookup) ?? (seen.has(key) ? `A fala ${gap.origin.time} da reunião ${gap.origin.meeting} aparece duas vezes. Junte os pedidos numa entrada.` : null);
    seen.add(key);
    return problem ? [`"${gap.request}": ${problem}`] : [];
  });
}

/** Quantos requisitos e perguntas citam cada fala. */
export function countCitations(requirements: Requirements): Map<string, number> {
  const counts = new Map<string, number>();
  const { functional, nonFunctional, rules, questions } = requirements;
  for (const item of [...functional, ...nonFunctional, ...rules, ...questions])
    if (item.origin) counts.set(gapKey(item.origin), (counts.get(gapKey(item.origin)) ?? 0) + 1);
  return counts;
}

/** O que a tela mostra: as falas por decidir, as pedidas ao agente que ainda não viraram item, e as descartadas. */
export function coverageLists(
  gaps: readonly Gap[],
  decisions: readonly GapDecision[],
  requirements: Requirements,
  meetings: MeetingSegments,
): Pick<CoverageView, 'gaps' | 'dismissed'> {
  const lookup = quoteLookup(meetings);
  const decided = new Map(decisions.map((d) => [gapKey(d.origin), d]));
  const cited = countCitations(requirements);
  const open = new Map<string, Gap & { asked: boolean }>();
  for (const gap of gaps) {
    const key = gapKey(gap.origin);
    const decision = decided.get(key);
    if (open.has(key) || originProblem(gap.origin, meetings, lookup) || decision?.decision === 'nao') continue;
    if (decision && (cited.get(key) ?? 0) > decision.citations) continue;
    open.set(key, { ...gap, asked: !!decision });
  }
  return {
    gaps: [...open.values()].sort((a, b) => byTime(a.origin, b.origin)).map((gap) => ({ ...view(gap, lookup), asked: gap.asked })),
    dismissed: decisions
      .filter((d) => d.decision === 'nao' && !originProblem(d.origin, meetings, lookup))
      .sort((a, b) => byTime(a.origin, b.origin))
      .map((d) => view(d, lookup)),
  };
}

function view({ origin, request }: Gap, lookup: QuoteLookup): CoverageGap {
  const segment = lookup(origin);
  return { meeting: origin.meeting, time: origin.time, speaker: segment?.speaker ?? origin.speaker, quote: segment?.text.trim() ?? '', request };
}

function byTime(a: Origin, b: Origin): number {
  return compareMeetings(a.meeting, b.meeting) || seconds(a.time) - seconds(b.time);
}

function seconds(clock: string): number {
  return clock.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}
