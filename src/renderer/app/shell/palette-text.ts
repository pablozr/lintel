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
 * Parte o trecho para marcar o que a busca casou (ADR-0039): cada termo vale pelo começo da palavra, e
 * termo com pontuação no meio, como "e-mail", vale como sequência de palavras.
 * São pedaços de texto: a tela os escreve como texto, nunca como HTML.
 */
export function pieces(excerpt: string, query: string): Piece[] {
  const terms = fold(query)
    .split(/\s+/)
    .map((term) => term.match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((term) => term.length);
  const words = [...excerpt.matchAll(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu)].map((word) => ({
    start: word.index,
    text: word[0],
    folded: fold(word[0]),
  }));
  const parts: Piece[] = [];
  let done = 0;
  for (let i = 0; i < words.length; i++) {
    let end = 0;
    let last = i;
    for (const term of terms) {
      const run = words.slice(i, i + term.length);
      const tail = term.length - 1;
      const hit =
        run.length === term.length &&
        run.every((word, n) => (n < tail ? word.folded === term[n] : word.folded.startsWith(term[n]!)));
      if (!hit) continue;
      const until = run[tail]!.start + prefixEnd(run[tail]!.text, term[tail]!.length);
      if (until > end) [end, last] = [until, i + tail];
    }
    if (!end) continue;
    if (words[i]!.start > done) parts.push({ text: excerpt.slice(done, words[i]!.start), hit: false });
    parts.push({ text: excerpt.slice(words[i]!.start, end), hit: true });
    done = end;
    i = last;
  }
  if (done < excerpt.length) parts.push({ text: excerpt.slice(done), hit: false });
  return parts;
}

/** Onde o termo termina no original: o acento solto conta no texto e não na comparação. */
function prefixEnd(word: string, length: number): number {
  let end = 1;
  while (fold(word.slice(0, end)).length < length) end++;
  // Marca acima do BMP, como o seletor de variante de um ideograma, ocupa duas unidades.
  while (/^\p{M}/u.test(word.slice(end))) end += word.codePointAt(end)! > 0xffff ? 2 : 1;
  return end;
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
