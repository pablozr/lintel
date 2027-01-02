import type { DiffFile, DiffLine } from './contracts';
import { fenceAfter, HEADING, isDelimiterRow, readInline, rowCells, RULE, TASK, type Inline, type Piece } from './markdown';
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
/** O que dá para esconder ao lado de uma palavra mudada: a ênfase se vê na própria palavra. O destino de um link, não. */
const EMPHASIS = /^[\s*_~=\\`]*$/;
/** O que dá para esconder numa linha sem marca por palavra: além da ênfase, as barras, que viram colunas. */
const PLAIN = /^[\s*_~=\\`|]*$/;

/** O hífen de lista do Markdown, ao lado do sinal da margem, parecia outra linha que saiu. O asterisco fica: trocar um pelo outro é uma mudança. */
export function bulleted(files: readonly DiffFile[]): DiffFile[] {
  return files.map((file) => ({ ...file, lines: file.lines.map((line) => ({ ...line, text: line.text.replace(/^(\s*)-(?= )/, '$1•') })) }));
}

/**
 * As linhas da comparação sem a sintaxe do Markdown. A formatação não pode esconder uma mudança: a linha em que só a
 * sintaxe mudou (um `**`, o destino de um link) sai como foi escrita. Na tabela, as células saem assim, nas colunas
 * delas. Sem marca por palavra, num trecho em que algo saiu e algo entrou, não dá para saber o que mudou: também sai
 * como foi escrita a linha que esconderia um link, uma imagem, o nível do título ou a citação.
 */
export function formatDiff(files: readonly DiffFile[]): { file: DiffFile; lines: ShownLine[] }[] {
  const written = bulleted(files);
  const words = markDiff(written);
  return files.map((file, f) => {
    const raw = written[f]!.lines;
    const marks = raw.map((line) => words.get(line));
    const layouts = /\.md$/i.test(file.path) ? layoutLines(file.lines) : [];
    const sources = layouts.map((layout, i) => (layout?.shape === 'row' ? sourceCells(layout, file.lines[i]!.text) : null));
    const unclear = unexplained(raw, marks);
    const sameLook = twins(file.lines, layouts);
    const sameSource = twins(file.lines, sources);
    const lines = file.lines.map(({ kind, text }, i): ShownLine => {
      const mask = changedMask(marks[i] ?? [{ text, changed: false }]);
      const layout = layouts[i];
      const source = sources[i];
      // A régua não tem texto: as gêmeas já cuidam dela.
      const clear = (view: Layout) => !hidesChange(text, mask, view) && (view.shape === 'rule' || !unclear(i) || PLAIN.test(hiddenSyntax(text, view).join('')));
      const shown = layout && !sameLook(i) && clear(layout) ? layout : source && !sameSource(i) && clear(source) ? source : null;
      if (shown) return { ...shown, kind, cells: shown.cells.map((cell) => cell.map((piece) => mark(piece, mask))) };
      return { kind, shape: layout === null ? 'code' : 'text', quote: false, cells: [[mark({ kind: 'text', text: raw[i]!.text, at: 0, size: text.length }, mask)]] };
    });
    return { file, lines };
  });
}

/** Diz se uma linha que entrou ou saiu se leria igual a outra, escrita de outro jeito, do outro lado. */
function twins(lines: readonly DiffLine[], layouts: readonly (Layout | null)[]): (index: number) => boolean {
  const sides = { entrou: new Map<string, Set<string>>(), saiu: new Map<string, Set<string>>() };
  const visible = layouts.map((layout) => layout?.cells.flat().map((p) => p.text).join('').trim() ?? '');
  lines.forEach(({ kind, text }, i) => {
    if ((kind !== 'entrou' && kind !== 'saiu') || !text.trim() || !layouts[i]) return;
    const same = sides[kind].get(visible[i]!);
    if (same) same.add(text);
    else sides[kind].set(visible[i]!, new Set([text]));
  });
  return (i) => {
    const { kind, text } = lines[i]!;
    if ((kind !== 'entrou' && kind !== 'saiu') || !text.trim()) return false;
    const twin = sides[kind === 'entrou' ? 'saiu' : 'entrou'].get(visible[i]!);
    return !!twin && (twin.size > 1 || !twin.has(text));
  };
}

/** Diz se a linha está num trecho com os dois lados sem que as marcas expliquem o que mudou nela. */
function unexplained(lines: readonly DiffLine[], marks: readonly (Segment[] | undefined)[]): (index: number) => boolean {
  const key = (text: string) => text.replace(/\s+/g, '');
  // O que ficou de cada linha marcada: se é a linha inteira do outro lado, ela só ganhou ou perdeu texto.
  const kept = new Set(marks.flatMap((segments) => (segments ? [key(segments.filter((s) => !s.changed).map((s) => s.text).join(''))] : [])));
  const both = new Set<number>();
  for (let at = 0; at < lines.length; at++) {
    const start = at;
    while (lines[at]?.kind === 'saiu') at++;
    const middle = at;
    while (lines[at]?.kind === 'entrou') at++;
    if (start < middle && middle < at) for (let i = start; i < at; i++) both.add(i);
    if (at > start) at--;
  }
  return (i) => both.has(i) && !marks[i] && !kept.has(key(lines[i]!.text));
}

/** A forma de cada linha, ou null na que está dentro de uma cerca de código do lado dela. */
function layoutLines(lines: readonly DiffLine[]): (Layout | null)[] {
  const open: Record<'entrou' | 'saiu', string | null> = { entrou: null, saiu: null };
  return lines.map(({ kind, text, fences }) => {
    // O trecho pulado pode ter aberto ou fechado uma cerca.
    if (kind === 'salto') {
      Object.assign(open, fences ?? { entrou: null, saiu: null });
      return layoutLine('');
    }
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
  if (RULE.test(body) || EQUALS.test(body) || isDelimiterRow(body)) return { shape: 'rule', quote, cells: [[]] };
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

/** A linha da tabela com cada célula como foi escrita. */
function sourceCells(layout: Layout, text: string): Layout {
  const from = QUOTE.exec(text)?.[0].length ?? 0;
  return { ...layout, cells: rowCells(text.slice(from))!.map((cell) => [{ kind: 'text', text: cell.text, at: from + cell.at, size: cell.text.length }]) };
}

/** Os caracteres da linha que a tela não mostra, cada um na posição dele; os outros ficam vazios. */
function hiddenSyntax(text: string, { cells }: Layout): string[] {
  const syntax = text.split('');
  for (const piece of cells.flat()) {
    // O rótulo de um link só mostra o texto: com mais que ênfase dentro dele (uma imagem), conta como escondido.
    const label = piece.kind === 'link' || piece.kind === 'image' ? text.slice(piece.at, piece.at + piece.size) : '';
    if (label.length !== piece.text.length && /[[\]&]/.test(label)) continue;
    syntax.fill('', piece.at, piece.at + piece.size);
  }
  return syntax;
}

/** Algum trecho mudado ficou sem nada à vista, ou levou junto algo que a tela não mostra. */
function hidesChange(text: string, mask: string, layout: Layout): boolean {
  const syntax = hiddenSyntax(text, layout);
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
