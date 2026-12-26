import { parse } from 'yaml';
import type { JudgedItem } from './judge';

/** Uma falha de uma execução: um item do gabarito que o juiz não achou (ou achou proibido) ou uma fonte inválida. */
export interface Failure {
  id: string;
  kind: JudgedItem['kind'] | 'fonte';
  texto: string;
  veredito: JudgedItem['veredito'] | null;
  trecho: string | null;
  motivo: string | null;
}

/** As notas de uma execução. Frações de 0 a 1; null quando a etapa ou o gabarito não tem a métrica. */
export interface RunScore {
  cobertura: number | null;
  /** Proibidos presentes mais itens com fonte que não existe na transcrição. */
  invencoes: number;
  perguntas: number | null;
  formato: number | null;
  falhas: Failure[];
}

/** O que a checagem determinística achou no documento: as fontes inválidas e, nos requisitos, o formato. */
export interface DocumentCheck {
  sourceProblems: string[];
  /** null quando a etapa não mede formato (a ata). */
  format: { items: number; badItems: number } | null;
}

/** Limites mínimos de `docs/evals/README.md`. Ajuste lá e aqui, com o motivo. */
export const LIMITS = { cobertura: 0.9, invencoes: 0, perguntas: 2 / 3, formato: 1 } as const;

export function scoreRun(judged: readonly JudgedItem[], check: DocumentCheck): RunScore {
  const invalid = judged.find((j) => j.kind === 'proibido' && j.motivo);
  if (invalid) throw new Error(`Nota inválida para o proibido ${invalid.id}: ${invalid.motivo}`);
  const required = judged.filter((j) => j.kind === 'obrigatorio');
  const questions = judged.filter((j) => j.kind === 'pergunta');
  const failed = judged.filter((j) => (j.kind === 'proibido' ? j.veredito === 'presente' : j.veredito !== 'presente'));
  const forbidden = judged.filter((j) => j.kind === 'proibido' && j.veredito === 'presente').length;
  return {
    cobertura: fraction(required),
    invencoes: forbidden + check.sourceProblems.length,
    perguntas: fraction(questions),
    formato: check.format ? (check.format.items ? (check.format.items - check.format.badItems) / check.format.items : 0) : null,
    falhas: [
      ...failed.map(({ id, kind, texto, veredito, trecho, motivo }) => ({ id, kind, texto, veredito, trecho, motivo })),
      ...check.sourceProblems.map((texto) => ({ id: '–', kind: 'fonte' as const, texto, veredito: null, trecho: null, motivo: null })),
    ],
  };
}

function fraction(items: readonly JudgedItem[]): number | null {
  return items.length ? items.filter((j) => j.veredito === 'presente').length / items.length : null;
}

export interface MetricSummary {
  media: number;
  pior: number;
}

export interface CaseSummary {
  cobertura: MetricSummary | null;
  invencoes: MetricSummary | null;
  perguntas: MetricSummary | null;
  formato: MetricSummary | null;
  /** A média atinge os limites e nenhuma execução inventou nada. */
  passa: boolean;
}

/** Média e pior resultado das execuções de um caso. No pior, invenção é o maior número; o resto, o menor. */
export function summarize(scores: readonly RunScore[], expected = scores.length): CaseSummary {
  const metric = (values: (number | null)[], worst: (...n: number[]) => number): MetricSummary | null => {
    const known = values.filter((v): v is number => v !== null);
    return known.length ? { media: known.reduce((a, b) => a + b, 0) / known.length, pior: worst(...known) } : null;
  };
  const summary = {
    cobertura: metric(scores.map((s) => s.cobertura), Math.min),
    invencoes: metric(scores.map((s) => s.invencoes), Math.max),
    perguntas: metric(scores.map((s) => s.perguntas), Math.min),
    formato: metric(scores.map((s) => s.formato), Math.min),
  };
  const meets = (m: MetricSummary | null, limit: number) => !m || m.media >= limit - 1e-9;
  const passa =
    scores.length === expected && expected > 0 && scores.every((score) => score.cobertura !== null) &&
    meets(summary.cobertura, LIMITS.cobertura) &&
    meets(summary.perguntas, LIMITS.perguntas) &&
    meets(summary.formato, LIMITS.formato) &&
    (summary.invencoes?.pior ?? 0) <= LIMITS.invencoes;
  return { ...summary, passa };
}

/** Os tempos citados na ata (`` `mm:ss` ``) que não são o começo de nenhuma fala da transcrição. */
export function ataSourceProblems(ata: string, clocks: ReadonlySet<string>): string[] {
  const cited = [...ata.matchAll(/`(\d{1,2}:\d{2}(?::\d{2})?)`/g)].map((m) => m[1] ?? '');
  return [...new Set(cited)].filter((clock) => !clocks.has(clock)).map((clock) => `\`${clock}\` não é o começo de nenhuma fala da transcrição.`);
}

/**
 * Formato e fontes dos requisitos, a partir dos problemas da checagem do app (`ID: mensagem`):
 * origem que não existe na transcrição é invenção; qualquer problema deixa o item fora do formato.
 */
export function requirementsCheck(yaml: string | null, problems: readonly string[]): DocumentCheck {
  const sourceProblems = problems.filter((p) => /(^|: )Origem /.test(p));
  const ids = yaml === null ? [] : requirementIds(yaml);
  const badItems = ids.filter((id) => !id || problems.some((problem) => problem.startsWith(id + ': '))).length;
  return { sourceProblems, format: { items: ids.length, badItems } };
}

function requirementIds(text: string): string[] {
  let data: unknown;
  try {
    data = parse(text);
  } catch {
    return [];
  }
  if (typeof data !== 'object' || data === null) return [];
  const record = data as Record<string, unknown>;
  return ['funcionais', 'nao_funcionais', 'regras'].flatMap((key) => {
    const items = record[key];
    if (!Array.isArray(items)) return [];
    return items.map((item: unknown) => {
      if (!item || typeof item !== 'object' || !('id' in item) || typeof item.id !== 'string') return '';
      return item.id.trim();
    });
  });
}
