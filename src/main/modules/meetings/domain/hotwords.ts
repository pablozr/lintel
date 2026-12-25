/**
 * Quanto cada token de um termo do vocabulário ganha na busca do Parakeet. Medido com termos falados
 * por vozes sintéticas e com fala humana sem nenhum termo (ADR-0035).
 */
export const HOTWORD_WEIGHT = 3;

/** O `▁` que abre palavra no `tokens.txt`. */
const WORD_START = '▁';

/** O `tokens.txt` do modelo: um token e o número dele por linha. */
export function readTokens(source: string): Map<string, number> {
  const tokens = new Map<string, number>();
  for (const line of source.split(/\r?\n/)) {
    const space = line.lastIndexOf(' ');
    if (space > 0) tokens.set(line.slice(0, space), Number(line.slice(space + 1)));
  }
  return tokens;
}

/**
 * Os termos no formato que o sherpa-onnx espera (`▁S A P :3/▁Pro t he us :3`), ou undefined se não
 * sobra nenhum. O modelo não traz o vocabulário do BPE em arquivo, mas os números dos tokens seguem a
 * ordem das junções: juntar sempre o par de número menor dá a mesma divisão. Um termo com uma letra que
 * o modelo não conhece fica de fora: ele nunca sairia na transcrição.
 */
export function hotwords(terms: readonly string[], tokens: ReadonlyMap<string, number>, weight = HOTWORD_WEIGHT): string | undefined {
  const phrases = terms.flatMap((term) => {
    const pieces = term.trim().split(/\s+/).filter(Boolean).flatMap((word) => split(word, tokens));
    // `/` e `:` separam termos e pesos: soltos num token, quebrariam a lista.
    const usable = pieces.length > 0 && pieces.every((piece) => tokens.has(piece) && !/[/:]/.test(piece));
    return usable ? [`${pieces.join(' ')} :${weight}`] : [];
  });
  return phrases.length ? phrases.join('/') : undefined;
}

function split(word: string, tokens: ReadonlyMap<string, number>): string[] {
  const pieces = [WORD_START, ...word];
  for (;;) {
    let at = -1;
    let lowest = Infinity;
    for (let i = 0; i + 1 < pieces.length; i++) {
      const id = tokens.get(`${pieces[i]}${pieces[i + 1]}`);
      if (id !== undefined && id < lowest) {
        lowest = id;
        at = i;
      }
    }
    if (at < 0) return pieces;
    pieces.splice(at, 2, `${pieces[at]}${pieces[at + 1]}`);
  }
}
