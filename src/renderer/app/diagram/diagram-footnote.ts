import { wrap } from './diagram-layout';

/** Sobra por letra a 12px: a linha quebra antes de passar da borda. */
const CHAR = 7.5;
/** Chinês, japonês e coreano ocupam a largura cheia da letra. */
const WIDE_CHAR = 12;
const WIDE = /[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7ff\uf900-\ufaff\uff00-\uff60]/;
const PAD = 16;
const MIN_WIDTH = 640;
export const FOOTNOTE_LINE = 16;

/** Onde a nota entra debaixo do desenho exportado, e o tamanho que o arquivo passa a ter. */
export function footnoteBox(note: string, drawing: { width: number; height: number }) {
  const base = Math.max(drawing.width, MIN_WIDTH);
  const char = WIDE.test(note) ? WIDE_CHAR : CHAR;
  const lines = wrap(note, Math.floor((base - 2 * PAD) / char));
  // Um nome sem espaços não quebra: quem cede é a largura.
  const width = Math.max(base, ...lines.map((l) => l.length * char + 2 * PAD));
  const top = drawing.height + PAD;
  return { lines, width, height: top + lines.length * FOOTNOTE_LINE + PAD / 2, x: PAD, top };
}
