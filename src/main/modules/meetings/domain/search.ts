const MAX_TERMS = 16;

/** Como o FTS5 compara (`remove_diacritics 2`): sem acento e sem maiúscula. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** As palavras a procurar. Um pedaço sem letra nem número não acha nada e fica de fora. */
export function searchTerms(text: string): string[] {
  return text
    .replaceAll('\0', ' ')
    .split(/\s+/)
    .filter((term) => /[\p{L}\p{N}]/u.test(term))
    .slice(0, MAX_TERMS);
}

/** Cada palavra procurada começa alguma palavra do texto, como na busca do app (ADR-0039). */
export function matchesTerms(text: string, terms: readonly string[]): boolean {
  const words = plain(text).split(/[^\p{L}\p{N}]+/u);
  return terms.flatMap((term) => plain(term).match(/[\p{L}\p{N}]+/gu) ?? []).every((start) => words.some((word) => word.startsWith(start)));
}

/** O começo do dia local `aaaa-mm-dd` em ISO, andando `plus` dias. */
function dayStart(day: string | null, plus = 0): string | null {
  const match = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day ?? '');
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + plus);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** De `from` até antes de `until`, para o dia do "até" entrar inteiro. */
export function searchPeriod(from: string | null, to: string | null): { from: string | null; until: string | null } {
  return { from: dayStart(from), until: dayStart(to, 1) };
}

const EXCERPT_WORDS = 16;
const LEAD_WORDS = 4;

/**
 * O pedaço da fala em volta da primeira palavra procurada. Feito aqui, e não pelo `snippet` do
 * FTS5, que percorre todas as ocorrências do índice e estoura o tempo em palavra comum (ADR-0039).
 */
export function searchExcerpt(text: string, terms: readonly string[]): string {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= EXCERPT_WORDS) return text;
  // Termo com pontuação, como "e-mail", vale como sequência de palavras: o começo só conta na última.
  const phrases = terms.map((term) => plain(term).match(/[\p{L}\p{N}]+/gu) ?? []).filter((phrase) => phrase.length);
  const parts = words.flatMap((word, index) => (plain(word).match(/[\p{L}\p{N}]+/gu) ?? []).map((text) => ({ text, index })));
  const found = parts.findIndex((_, i) =>
    phrases.some((phrase) =>
      phrase.every((term, n) => (n < phrase.length - 1 ? parts[i + n]?.text === term : parts[i + n]?.text.startsWith(term))),
    ),
  );
  const at = parts[found]?.index ?? 0;
  const first = Math.max(0, Math.min(at - LEAD_WORDS, words.length - EXCERPT_WORDS));
  const end = first + EXCERPT_WORDS;
  return `${first > 0 ? '…' : ''}${words.slice(first, end).join(' ')}${end < words.length ? '…' : ''}`;
}
