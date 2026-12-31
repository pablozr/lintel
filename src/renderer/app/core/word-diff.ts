import type { DiffFile, DiffLine } from '../../../shared/contracts';

/** Um pedaço da linha; juntos, os pedaços são a linha como ela é. */
export interface Segment {
  text: string;
  changed: boolean;
}

/** Emoji inteiro (tecla, bandeira, tom de pele, família), número (com ponto e vírgula) ou palavra (com acento, hífen e apóstrofo); o resto, sinal por sinal. */
const TOKEN = /[\d#*]\uFE0F?\u20E3|\p{RI}{2}|\p{ExtPict}[\p{EMod}\uFE0F\u{E0020}-\u{E007F}]*(?:\u200D\p{ExtPict}[\p{EMod}\uFE0F]*)*|\p{N}+(?:[.,]\p{N}+)*|[\p{L}\p{M}\p{N}]+(?:[-'’][\p{L}\p{M}\p{N}]+)*|[^\s\p{L}\p{M}\p{N}]/gu;
const WORD = /^[\p{L}\p{M}\p{N}]/u;
/** Duas linhas são a mesma frase quando as palavras em comum são ao menos metade das duas (Dice). */
const SIMILAR = 0.5;
/** Acima disto a linha não é comparada por palavra. */
const MAX_LINE = 2_000;
/** Linhas de um trecho, dos dois lados: acima disto nem procura as idênticas. */
const MAX_LINES = 10_000;
/** Células de comparação por tela: o trecho que não cabe no que sobrou fica no diff por linha. */
const BUDGET = 2_000_000;
/** Expoente da semelhança na soma: um par quase igual vale mais que dois só parecidos. */
const SHARPEN = 8;
/** O custo fixo de cada par, para muitas linhas curtas também gastarem o orçamento. */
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

/** As posições das linhas que não existem do outro lado. A idêntica não mudou, mesmo fora de lugar. */
function withoutTwin(lines: readonly string[], others: readonly string[]): number[] {
  const key = (text: string) => (text.length > MAX_LINE ? text : text.normalize('NFC').replace(/\s+/g, ' ').trim());
  const twins = new Map<string, number>();
  for (const other of others) twins.set(key(other), (twins.get(key(other)) ?? 0) + 1);
  return lines.flatMap((line, i) => {
    const left = twins.get(key(line)) ?? 0;
    twins.set(key(line), left - 1);
    return left > 0 ? [] : [i];
  });
}

/** O peso do par, de 0 a 1, pelas palavras em comum (Dice). Abaixo do limiar não são a mesma frase: 0. */
function similarity(a: Line | null, b: Line | null): number {
  const total = (a?.words ?? 0) + (b?.words ?? 0);
  // Tamanhos diferentes demais não chegam ao limiar: nem compara.
  if (!a || !b || !total || (2 * Math.min(a.words, b.words)) / total < SIMILAR) return 0;
  const score = (2 * common(a.tokens, b.tokens).words) / total;
  return score >= SIMILAR ? score ** SHARPEN : 0;
}

/**
 * Pareia as linhas que saíram com as que entraram, na ordem e com o maior peso somado, e marca
 * as palavras que mudaram. Sem par, sem mudança ou acima dos limites, a posição fica null.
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
  if (!removed.length || !added.length || removed.length + added.length > MAX_LINES) return out;
  const from = withoutTwin(removed, added);
  const to = withoutTwin(added, removed);
  const fixed = from.length * to.length * PAIR_COST;
  if (!fixed || fixed > budget.left) return out;
  const before = from.map((i) => read(removed[i]!));
  const after = to.map((j) => read(added[j]!));
  const size = (lines: (Line | null)[]) => lines.reduce((sum, line) => sum + (line?.tokens.length ?? 0), 0);
  const cost = fixed + size(before) * size(after);
  if (cost > budget.left) return out;
  budget.left -= cost;

  const scores = before.map((a) => after.map((b) => similarity(a, b)));
  // best[i][j]: a maior soma possível só com as linhas de i e de j em diante.
  const best = Array.from({ length: before.length + 1 }, () => new Float64Array(after.length + 1));
  for (let i = before.length - 1; i >= 0; i--)
    for (let j = after.length - 1; j >= 0; j--)
      best[i]![j] = Math.max(best[i + 1]![j]!, best[i]![j + 1]!, scores[i]![j]! && scores[i]![j]! + best[i + 1]![j + 1]!);
  for (let i = 0, j = 0; i < before.length && j < after.length; ) {
    if (best[i]![j] === best[i + 1]![j]) i++;
    else if (best[i]![j] === best[i]![j + 1]) j++;
    else {
      const [a, b] = [before[i]!, after[j]!];
      const kept = common(a.tokens, b.tokens);
      out.removed[from[i++]!] = segments(a, kept.a);
      out.added[to[j++]!] = segments(b, kept.b);
    }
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
