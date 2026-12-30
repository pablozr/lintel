/**
 * Trocar uma palavra ou expressão nas falas. A tela usa isto para a prévia, e o main refaz a conta
 * antes de gravar, para os dois não discordarem.
 */

/** O tamanho máximo de uma fala corrigida. */
export const MAX_LINE_LENGTH = 5_000;

const WORD_CHAR = /[\p{L}\p{M}\p{N}]/u;
/** O maior trecho que ainda é "uma palavra ou expressão", e não uma fala reescrita. */
const MAX_TERM_WORDS = 4;
const graphemes = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' });

export interface TermMatch {
  start: number;
  end: number;
}

export interface LineReplacement {
  /** A posição da fala na lista recebida. */
  line: number;
  before: string;
  after: string;
  count: number;
}

/** Os espaços como a correção de uma fala os guarda. */
export function tidyLine(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

/**
 * O texto pronto para comparar (acento composto, espaços juntos e, se for o caso, minúsculas), com o
 * caminho de volta: só começo e fim de letra têm posição no original, para não cortar um acento.
 */
function fold(text: string, caseSensitive: boolean): { folded: string; starts: Map<number, number>; ends: Map<number, number> } {
  let folded = '';
  const starts = new Map<number, number>();
  const ends = new Map<number, number>();
  for (const { segment, index } of graphemes.segment(text)) {
    let next = segment.normalize('NFC');
    if (/^\s+$/.test(next)) {
      if (folded.endsWith(' ')) continue;
      next = ' ';
    } else if (!caseSensitive) next = next.toLowerCase();
    starts.set(folded.length, index);
    folded += next;
    ends.set(folded.length, index + segment.length);
  }
  return { folded, starts, ends };
}

/** A comparação barata, para não separar letra por letra a fala que nem tem o termo. */
function plain(text: string, caseSensitive: boolean): string {
  const composed = text.normalize('NFC').replace(/\s+/g, ' ');
  return caseSensitive ? composed : composed.toLowerCase();
}

const isWordChar = (char: string | undefined): boolean => char !== undefined && WORD_CHAR.test(char);

/**
 * Onde o termo aparece como palavra inteira. O termo é texto, nunca expressão regular; os espaços
 * das pontas dele não contam.
 */
export function findTerm(text: string, term: string, caseSensitive: boolean): TermMatch[] {
  const needle = fold(tidyLine(term), caseSensitive).folded;
  if (!needle || !plain(text, caseSensitive).includes(plain(tidyLine(term), caseSensitive))) return [];
  const { folded, starts, ends } = fold(text, caseSensitive);
  const matches: TermMatch[] = [];
  let from = 0;
  for (let at = folded.indexOf(needle, from); at !== -1; at = folded.indexOf(needle, from)) {
    const start = starts.get(at);
    const end = ends.get(at + needle.length);
    const whole =
      start !== undefined &&
      end !== undefined &&
      !isWordChar(Array.from(text.slice(Math.max(0, start - 2), start)).at(-1)) &&
      !isWordChar(Array.from(text.slice(end, end + 2))[0]);
    if (whole) matches.push({ start, end });
    from = whole ? at + needle.length : at + 1;
  }
  return matches;
}

function splice(text: string, matches: readonly TermMatch[], replacement: string): string {
  let out = '';
  let at = 0;
  for (const { start, end } of matches) {
    out += text.slice(at, start) + replacement;
    at = end;
  }
  return out + text.slice(at);
}

/** O substituto entra como foi digitado: `$&` e barra são só texto. */
export function replaceTerm(text: string, term: string, replacement: string, caseSensitive: boolean): string {
  return splice(text, findTerm(text, term, caseSensitive), replacement);
}

/** As falas que mudam com a troca, sem contar espaços. `after` já vem com eles arrumados. */
export function linesToReplace(lines: readonly string[], term: string, replacement: string, caseSensitive: boolean): LineReplacement[] {
  return lines.flatMap((before, line) => {
    const matches = findTerm(before, term, caseSensitive);
    const after = tidyLine(splice(before, matches, tidyLine(replacement)));
    return !matches.length || after === tidyLine(before) ? [] : [{ line, before, after, count: matches.length }];
  });
}

/** A pontuação de frase que cerca uma palavra. `#`, `+`, o ponto de ".NET" e o menos de "-5" são parte dela. */
const OPENING = /^(?:\.{2,}|["'“‘«([{¿¡…]|[–—-](?!\p{N}))/u;
const CLOSING = /["'”’»)\]}.,;:!?…–—-]$/;

/** A troca de um trecho por outro, sem a pontuação que ficou igual nas pontas. Null se não é troca de palavra. */
function termChange(removed: readonly string[], added: readonly string[]): { term: string; replacement: string } | null {
  if (!removed.length || !added.length || removed.length > MAX_TERM_WORDS || added.length > MAX_TERM_WORDS) return null;
  // Um trecho comum no meio quer dizer duas correções separadas.
  if (removed.some((word) => added.includes(word))) return null;
  let term = removed.join(' ');
  let replacement = added.join(' ');
  for (let mark = OPENING.exec(term)?.[0]; mark && replacement.startsWith(mark); mark = OPENING.exec(term)?.[0]) {
    term = term.slice(mark.length);
    replacement = replacement.slice(mark.length);
  }
  while (term.at(-1) === replacement.at(-1) && CLOSING.test(term)) {
    term = term.slice(0, -1);
    replacement = replacement.slice(0, -1);
  }
  // A vírgula que a pessoa pôs ou tirou na mesma edição não é da palavra. O ponto pode ser: "S.A.".
  term = term.replace(/[,;:!?…]+$/, '');
  replacement = replacement.replace(/[,;:!?…]+$/, '');
  // Só pontuação a mais ou a menos não é troca de palavra.
  const bare = (text: string) => text.replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '');
  if (!bare(term) || !bare(replacement)) return null;
  // "C" por "C#" ou "C+" por "C++" não se oferece: nas outras falas, um "C#" já certo viraria "C##".
  if (replacement.toLowerCase().startsWith(term.toLowerCase()) && /^[#+]+$/.test(replacement.slice(term.length))) return null;
  // O mesmo acento escrito de outro jeito também não é troca.
  if (bare(term).normalize('NFC') === bare(replacement).normalize('NFC')) {
    // "C#" por "C++" é.
    const symbol = (text: string) => /[#+]+$/.exec(text)?.[0];
    if (!symbol(term) || !symbol(replacement) || symbol(term) === symbol(replacement)) return null;
  }
  return { term, replacement };
}

/** Em palavras vizinhas, a mesma troca repetida ("çape çape") é uma palavra só, e não uma expressão. */
function repeatedChange(removed: readonly string[], added: readonly string[]): { term: string; replacement: string } | null {
  const [first, ...rest] = removed.map((word, i) => termChange([word], added.slice(i, i + 1)));
  return first && rest.length && rest.every((change) => change && sameChange(change, first)) ? first : null;
}

function sameChange(a: { term: string; replacement: string }, b: { term: string; replacement: string }): boolean {
  return a.term.toLowerCase() === b.term.toLowerCase() && a.replacement === b.replacement;
}

/**
 * A palavra ou expressão que a pessoa trocou ao corrigir uma fala, para oferecer a mesma troca nas
 * outras. Null se ela fez trocas diferentes, só pôs ou só tirou texto, ou reescreveu a fala.
 */
export function changedTerm(before: string, after: string): { term: string; replacement: string } | null {
  const old = tidyLine(before).split(' ');
  const next = tidyLine(after).split(' ');
  if (old.length !== next.length) {
    let head = 0;
    while (head < old.length && head < next.length && old[head] === next[head]) head++;
    let tail = 0;
    while (tail < old.length - head && tail < next.length - head && old.at(-1 - tail) === next.at(-1 - tail)) tail++;
    return termChange(old.slice(head, old.length - tail), next.slice(head, next.length - tail));
  }
  // Com o mesmo número de palavras, a mesma troca pode aparecer em vários pontos da fala.
  let found: { term: string; replacement: string } | null = null;
  for (let i = 0; i < old.length; i++) {
    if (old[i] === next[i]) continue;
    const start = i;
    while (i < old.length && old[i] !== next[i]) i++;
    const removed = old.slice(start, i);
    const added = next.slice(start, i);
    const change = repeatedChange(removed, added) ?? termChange(removed, added);
    if (!change || (found && !sameChange(found, change))) return null;
    found ??= change;
  }
  return found;
}
