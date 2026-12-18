import type { JudgeItem, JudgeItemKind } from './checklist';

export type Verdict = 'presente' | 'ausente' | 'contradito';

/** A nota do juiz para um item, já conferida contra o documento. */
export interface JudgedItem {
  id: string;
  kind: JudgeItemKind;
  texto: string;
  veredito: Verdict;
  /** O trecho do documento que o juiz citou. */
  trecho: string | null;
  /** Por que a nota do juiz foi trocada por `ausente`, quando foi. */
  motivo: string | null;
}

/** Os arquivos que o juiz lê e escreve na pasta dele. */
export const JUDGE_FILES = { document: 'documento.md', items: 'itens.json', verdicts: 'veredito.json' } as const;

export function judgeRequest(): string {
  return [
    `Julgue os itens de ${JUDGE_FILES.items} contra ${JUDGE_FILES.document}.`,
    `Escreva o resultado em ${JUDGE_FILES.verdicts}, um objeto por item, com o trecho copiado do documento.`,
  ].join(' ');
}

/**
 * Lê o que o juiz respondeu (o `veredito.json` ou um JSON no meio do texto) e confere cada nota:
 * item sem nota, nota sem trecho ou trecho que não está no documento contam como `ausente`.
 */
export function readVerdicts(raw: string, items: readonly JudgeItem[], document: string): JudgedItem[] {
  const answers = new Map<string, { veredito: unknown; trecho: unknown }>();
  for (const entry of jsonEntries(raw)) if (typeof entry['id'] === 'string') answers.set(entry['id'].trim(), { veredito: entry['veredito'], trecho: entry['trecho'] });
  const haystack = normalize(document);

  return items.map((item) => {
    const base = { id: item.id, kind: item.kind, texto: item.texto };
    const answer = answers.get(item.id);
    if (!answer) return { ...base, veredito: 'ausente', trecho: null, motivo: 'O juiz não deu nota a este item.' };
    const veredito = String(answer.veredito ?? '').trim().toLowerCase();
    const trecho = typeof answer.trecho === 'string' && answer.trecho.trim() ? answer.trecho.trim() : null;
    if (veredito === 'ausente') return { ...base, veredito: 'ausente', trecho, motivo: null };
    if (veredito !== 'presente' && veredito !== 'contradito')
      return { ...base, veredito: 'ausente', trecho, motivo: `Nota desconhecida: "${veredito}".` };
    if (!trecho) return { ...base, veredito: 'ausente', trecho: null, motivo: `"${veredito}" sem trecho.` };
    if (!quoteFound(trecho, haystack)) return { ...base, veredito: 'ausente', trecho, motivo: `"${veredito}", mas o trecho não está no documento.` };
    return { ...base, veredito, trecho, motivo: null };
  });
}

/** O trecho está no documento, ignorando caixa, espaços e marcação. Reticências separam pedaços, que vêm em ordem. */
function quoteFound(quote: string, haystack: string): boolean {
  const pieces = quote
    .split(/\.\.\.|…|\[\.\.\.]/)
    .map(normalize)
    .filter(Boolean);
  if (!pieces.length) return false;
  let from = 0;
  for (const piece of pieces) {
    const at = haystack.indexOf(piece, from);
    if (at === -1) return false;
    from = at + piece.length;
  }
  return true;
}

function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[*_`#>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** As entradas de um JSON que é uma lista ou um objeto com a lista em `itens`; aceita o JSON dentro de um texto. */
function jsonEntries(raw: string): Record<string, unknown>[] {
  for (const candidate of jsonCandidates(raw)) {
    let data: unknown;
    try {
      data = JSON.parse(candidate);
    } catch {
      continue;
    }
    const list = Array.isArray(data) ? data : isRecord(data) && Array.isArray(data['itens']) ? data['itens'] : null;
    if (list) return list.filter(isRecord);
  }
  return [];
}

function jsonCandidates(raw: string): string[] {
  const fenced = [...raw.matchAll(/```(?:json)?\s*\n([\s\S]*?)```/g)].map((m) => m[1] ?? '');
  const list = raw.indexOf('[');
  const object = raw.indexOf('{');
  const loose = [list === -1 ? null : raw.slice(list, raw.lastIndexOf(']') + 1), object === -1 ? null : raw.slice(object, raw.lastIndexOf('}') + 1)];
  return [raw.trim(), ...fenced, ...loose.filter((s): s is string => !!s)];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
