import type { DiffFile, DiffLine } from '../../../shared/contracts';

/** Um pedaço da linha; juntos, os pedaços são a linha como ela é. */
export interface Segment {
  text: string;
  changed: boolean;
}

/** Palavra (com acento, hífen e apóstrofo) ou número (com ponto e vírgula); o resto, sinal por sinal. */
const TOKEN = /\p{N}+(?:[.,]\p{N}+)*|[\p{L}\p{M}\p{N}]+(?:[-'’][\p{L}\p{M}\p{N}]+)*|[^\s\p{L}\p{M}\p{N}]/gu;
const WORD = /^[\p{L}\p{M}\p{N}]/u;
/** Duas linhas são a mesma frase quando as palavras em comum são ao menos metade das duas (Dice). */
const SIMILAR = 0.5;
/** Acima disto a linha não é comparada por palavra. */
const MAX_LINE = 2_000;
/** Células de comparação por tela: esgotadas, as linhas seguintes ficam no diff por linha. */
const BUDGET = 2_000_000;
/** O custo mínimo de tentar um par, para muitas linhas curtas também gastarem o orçamento. */
const PAIR_COST = 100;

interface Token {
  key: string;
  word: boolean;
  start: number;
  end: number;
}

interface Line {
  text: string;
  tokens: Token[];
  words: number;
}

export interface Budget {
  left: number;
}

export const newBudget = (): Budget => ({ left: BUDGET });

function read(text: string): Line | null {
  if (text.length > MAX_LINE) return null;
  const tokens = Array.from(text.matchAll(TOKEN), (match) => ({
    key: match[0].normalize('NFC'),
    word: WORD.test(match[0]),
    start: match.index,
    end: match.index + match[0].length,
  }));
  return { text, tokens, words: tokens.filter((t) => t.word).length };
}

/** A maior sequência comum (LCS): quais tokens de cada lado ficaram, e quantas palavras são. */
function common(a: Token[], b: Token[]): { a: boolean[]; b: boolean[]; words: number } {
  const width = b.length + 1;
  const table = new Uint16Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      table[i * width + j] =
        a[i]!.key === b[j]!.key
          ? table[(i + 1) * width + j + 1]! + 1
          : Math.max(table[(i + 1) * width + j]!, table[i * width + j + 1]!);
  const kept = { a: a.map(() => false), b: b.map(() => false), words: 0 };
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i]!.key === b[j]!.key) {
      if (a[i]!.word) kept.words++;
      kept.a[i++] = true;
      kept.b[j++] = true;
    } else if (table[(i + 1) * width + j]! >= table[i * width + j + 1]!) i++;
    else j++;
  }
  return kept;
}

/** Null quando nada mudou deste lado. O espaço entre dois sinais mudados entra no mesmo pedaço. */
function segments({ text, tokens }: Line, kept: boolean[]): Segment[] | null {
  if (kept.every(Boolean)) return null;
  const out: Segment[] = [];
  let at = 0;
  for (let i = 0; i < tokens.length; i++) {
    if (kept[i]) continue;
    const start = tokens[i]!.start;
    while (i + 1 < tokens.length && !kept[i + 1]) i++;
    const end = tokens[i]!.end;
    if (start > at) out.push({ text: text.slice(at, start), changed: false });
    out.push({ text: text.slice(start, end), changed: true });
    at = end;
  }
  if (at < text.length) out.push({ text: text.slice(at), changed: false });
  return out;
}

/**
 * Pareia cada linha que saiu com a mais parecida das que entraram depois do último par, e marca as
 * palavras que mudaram. Sem par, sem mudança ou acima dos limites, a posição fica null.
 */
export function pairWords(
  removed: readonly string[],
  added: readonly string[],
  budget: Budget = newBudget(),
): { removed: (Segment[] | null)[]; added: (Segment[] | null)[] } {
  const out = {
    removed: removed.map((): Segment[] | null => null),
    added: added.map((): Segment[] | null => null),
  };
  const cache: (Line | null | undefined)[] = [];
  let next = 0;
  for (let i = 0; i < removed.length && next < added.length && budget.left > 0; i++) {
    const before = read(removed[i]!);
    if (!before?.words) continue;
    let best: { j: number; score: number; after: Line; kept: ReturnType<typeof common> } | null = null;
    for (let j = next; j < added.length && budget.left > 0 && best?.score !== 1; j++) {
      const after = cache[j] === undefined ? (cache[j] = read(added[j]!)) : cache[j];
      budget.left -= PAIR_COST;
      if (!after?.words) continue;
      const total = before.words + after.words;
      // Tamanhos diferentes demais não chegam ao limiar: nem compara.
      if ((2 * Math.min(before.words, after.words)) / total < SIMILAR) continue;
      budget.left -= before.tokens.length * after.tokens.length;
      const kept = common(before.tokens, after.tokens);
      const score = (2 * kept.words) / total;
      if (score >= SIMILAR && score > (best?.score ?? 0)) best = { j, score, after, kept };
    }
    if (!best) continue;
    out.removed[i] = segments(before, best.kept.a);
    out.added[best.j] = segments(best.after, best.kept.b);
    next = best.j + 1;
  }
  return out;
}

/** As palavras mudadas de cada linha do diff: cada trecho que saiu é pareado com o que entrou no lugar. */
export function markDiff(files: readonly DiffFile[]): Map<DiffLine, Segment[]> {
  const marks = new Map<DiffLine, Segment[]>();
  const budget = newBudget();
  for (const { lines } of files) {
    let at = 0;
    const take = (kind: DiffLine['kind']): DiffLine[] => {
      const start = at;
      while (lines[at]?.kind === kind) at++;
      return lines.slice(start, at);
    };
    while (at < lines.length) {
      const removed = take('saiu');
      const added = take('entrou');
      if (!removed.length && !added.length) {
        at++;
        continue;
      }
      const words = pairWords(removed.map((l) => l.text), added.map((l) => l.text), budget);
      removed.forEach((line, i) => words.removed[i] && marks.set(line, words.removed[i]));
      added.forEach((line, i) => words.added[i] && marks.set(line, words.added[i]));
    }
  }
  return marks;
}
