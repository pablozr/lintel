import type { DiffFile, DiffLine } from './contracts';
import { fenceAfter, HEADING, readInline, rowCells, RULE, TASK, type Inline, type Piece } from './markdown';
import { markDiff, type Segment } from './word-diff';

/** Um trecho da linha com o formato dele. Os `segments`, juntos, são o texto, com o que mudou marcado. */
export interface ShownPiece extends Inline {
  segments: Segment[];
}

/** Uma linha da comparação como a tela a mostra. Só `row` tem mais de uma célula. */
export interface ShownLine {
  kind: DiffLine['kind'];
  shape: 'text' | 'heading' | 'row' | 'rule' | 'code';
  quote: boolean;
  cells: ShownPiece[][];
}

interface Layout extends Omit<ShownLine, 'kind' | 'cells'> {
  cells: Piece[][];
}

const QUOTE = /^(?:\s*>)+\s?/;
const MARKER = /^\s*(?:[-*+]|\d{1,9}[.)])\s+/;
/** O sublinhado de um título. O de traços já é uma régua. */
const EQUALS = /^\s*=+\s*$/;
const DASHES = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/;
/** O que dá para esconder ao lado de uma palavra mudada: a ênfase se vê na própria palavra. O destino de um link, não. */
const EMPHASIS = /^[\s*_~=\\`]*$/;

/** O hífen de lista do Markdown, ao lado do sinal da margem, parecia outra linha que saiu. O asterisco fica: trocar um pelo outro é uma mudança. */
export function bulleted(files: readonly DiffFile[]): DiffFile[] {
  return files.map((file) => ({ ...file, lines: file.lines.map((line) => ({ ...line, text: line.text.replace(/^(\s*)-(?= )/, '$1•') })) }));
}

/**
 * As linhas da comparação sem a sintaxe do Markdown. A formatação não pode esconder uma mudança: a linha em que só a
 * sintaxe mudou (um `**`, o destino de um link) sai como foi escrita.
 */
export function formatDiff(files: readonly DiffFile[]): { file: DiffFile; lines: ShownLine[] }[] {
  const written = bulleted(files);
  const words = markDiff(written);
  return files.map((file, f) => {
    const raw = written[f]!.lines;
    const layouts = /\.md$/i.test(file.path) ? layoutLines(file.lines) : [];
    const sides = { entrou: new Map<string, Set<string>>(), saiu: new Map<string, Set<string>>() };
    const visible = layouts.map((layout) => layout?.cells.flat().map((p) => p.text).join('').trim() ?? '');
    file.lines.forEach(({ kind, text }, i) => {
      if ((kind !== 'entrou' && kind !== 'saiu') || !text.trim() || !layouts[i]) return;
      const same = sides[kind].get(visible[i]!);
      if (same) same.add(text);
      else sides[kind].set(visible[i]!, new Set([text]));
    });
    const lines = file.lines.map(({ kind, text }, i): ShownLine => {
      const mask = changedMask(words.get(raw[i]!) ?? [{ text, changed: false }]);
      const layout = layouts[i];
      const twin = kind === 'entrou' ? sides.saiu.get(visible[i]!) : kind === 'saiu' ? sides.entrou.get(visible[i]!) : undefined;
      const looksSame = !!text.trim() && !!twin && (twin.size > 1 || !twin.has(text));
      if (layout && !looksSame && !hidesChange(text, mask, layout)) return { ...layout, kind, cells: layout.cells.map((cell) => cell.map((piece) => mark(piece, mask))) };
      return { kind, shape: layout === null ? 'code' : 'text', quote: false, cells: [[mark({ kind: 'text', text: raw[i]!.text, at: 0, size: text.length }, mask)]] };
    });
    return { file, lines };
  });
}

/** A forma de cada linha, ou null na que está dentro de uma cerca de código do lado dela. */
function layoutLines(lines: readonly DiffLine[]): (Layout | null)[] {
  const open: Record<'entrou' | 'saiu', string | null> = { entrou: null, saiu: null };
  return lines.map(({ kind, text }) => {
    // O trecho pulado pode ter fechado a cerca.
    if (kind === 'salto') open.entrou = open.saiu = null;
    const side = kind === 'saiu' ? 'saiu' : 'entrou';
    const before = open[side];
    open[side] = fenceAfter(before, text);
    if (kind === 'igual') open.saiu = fenceAfter(open.saiu, text);
    return before || open[side] ? null : layoutLine(text);
  });
}

function layoutLine(text: string): Layout {
  let at = QUOTE.exec(text)?.[0].length ?? 0;
  const quote = at > 0;
  const body = text.slice(at);
  if ([RULE, DASHES, EQUALS].some((line) => line.test(body))) return { shape: 'rule', quote, cells: [[]] };
  const title = HEADING.exec(body)?.[2];
  if (title !== undefined) return { shape: 'heading', quote, cells: [read(title.replace(/\s#+\s*$/, ''), text.length - title.length)] };
  const row = rowCells(body);
  if (row) return { shape: 'row', quote, cells: row.map((cell) => read(cell.text, at + cell.at).map((p) => ({ ...p, text: p.text.replaceAll('\\|', '|') }))) };

  const pieces: Piece[] = [];
  const marker = MARKER.exec(body)?.[0];
  if (marker) {
    pieces.push({ kind: 'text', text: marker.replace('-', '•'), at, size: marker.length });
    at += marker.length;
    const task = TASK.exec(text.slice(at));
    if (task) {
      pieces.push({ kind: 'text', text: task[1] === ' ' ? '☐' : '☑', at, size: 3 });
      at += 3;
    }
  }
  return { shape: 'text', quote, cells: [[...pieces, ...read(text.slice(at), at)]] };
}

function read(text: string, from: number): Piece[] {
  return readInline(text).map((piece) => ({ ...piece, at: piece.at + from }));
}

/** Um `1` em cada posição da linha que mudou. */
function changedMask(segments: readonly Segment[]): string {
  return segments.map((s) => (s.changed ? '1' : '0').repeat(s.text.length)).join('');
}

/** Algum trecho mudado ficou sem nada à vista, ou levou junto algo que a tela não mostra. */
function hidesChange(text: string, mask: string, { cells }: Layout): boolean {
  const syntax = text.split('');
  for (const { at, size } of cells.flat()) syntax.fill('', at, at + size);
  return [...mask.matchAll(/1+/g)].some(({ 0: run, index }) => {
    const hidden = syntax.slice(index, index + run.length);
    return !EMPHASIS.test(hidden.join('')) || hidden.every(Boolean);
  });
}

function mark({ at, size, ...part }: Piece, mask: string): ShownPiece {
  const own = mask.slice(at, at + size);
  // Um rótulo com marcas dentro não tem as posições da linha: muda inteiro.
  if (size !== part.text.length) return { ...part, segments: [{ text: part.text, changed: own.includes('1') }] };
  return { ...part, segments: Array.from(own.matchAll(/0+|1+/g), ({ 0: run, index }) => ({ text: part.text.slice(index, index + run.length), changed: run.startsWith('1') })) };
}
