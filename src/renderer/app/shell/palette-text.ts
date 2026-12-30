/** O texto da paleta que não depende da tela: comparar, marcar o trecho achado e dizer que não achou. */

export interface Piece {
  text: string;
  hit: boolean;
}

/** Ignora acento e caixa na busca. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function matches(text: string, query: string): boolean {
  return fold(text).includes(fold(query));
}

/**
 * Parte o trecho para marcar o começo das palavras procuradas, como a busca compara (ADR-0039).
 * São pedaços de texto: a tela os escreve como texto, nunca como HTML.
 */
export function pieces(excerpt: string, query: string): Piece[] {
  const terms = fold(query).match(/[\p{L}\p{N}]+/gu) ?? [];
  const parts: Piece[] = [];
  let done = 0;
  for (const word of excerpt.matchAll(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu)) {
    const folded = fold(word[0]);
    const length = Math.max(0, ...terms.filter((term) => folded.startsWith(term)).map((term) => term.length));
    if (!length) continue;
    // O acento solto conta no texto e não na comparação: acha onde o termo termina no original.
    let end = 1;
    while (fold(word[0].slice(0, end)).length < length) end++;
    while (/^\p{M}/u.test(word[0].slice(end))) end++;
    if (word.index > done) parts.push({ text: excerpt.slice(done, word.index), hit: false });
    done = word.index + end;
    parts.push({ text: excerpt.slice(word.index, done), hit: true });
  }
  if (done < excerpt.length) parts.push({ text: excerpt.slice(done), hit: false });
  return parts;
}

/** A ordem dos grupos na tela, que é a mesma das setas. */
export function byGroup<T>(projects: T[], stages: T[], actions: T[], lines: T[]): T[] {
  return [...projects, ...stages, ...actions, ...lines];
}

export function emptyText(query: string, filtering: boolean): string {
  const asked = query.trim();
  if (!filtering) return `Nada com “${asked}”. Tente uma palavra que alguém disse na reunião.`;
  if (asked) return `Nada com “${asked}” nestes filtros. Tente outra palavra ou outro período.`;
  return 'Nenhuma fala com estes filtros. Tente outro falante ou um período maior.';
}
