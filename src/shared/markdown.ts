/**
 * Markdown dos artefatos em blocos tipados, para o template montar sem `innerHTML`: o texto vem de
 * agentes e nunca vira HTML. Cobre o que as etapas escrevem: títulos, parágrafos, listas, código,
 * citação, régua, tabelas, tarefas (`- [ ]`), `código`, links, negrito e itálico em linha. O resto sai como texto. `==texto==` marca o
 * que veio das notas do usuário (a ata cita as notas assim), para a tela mostrar em outra cor.
 */

import type { Segment } from './word-diff';

export interface Inline {
  kind: 'text' | 'code' | 'strong' | 'em' | 'mark' | 'link';
  text: string;
  /** O destino, só em `link`. Quem mostra decide se ele abre: o texto vem de agentes. */
  href?: string;
  /** O mesmo texto em pedaços, com as palavras que saíram (`del`) ou entraram (`ins`). Só no PDF da mudança. */
  words?: { tag: 'del' | 'ins'; segments: Segment[] };
}

export interface ListBlock {
  kind: 'list';
  ordered: boolean;
  items: Inline[][];
  /** Numa lista com tarefas: feita, por fazer ou null no item comum. */
  checked?: (boolean | null)[];
  /** Numa lista com itens dentro de itens: a profundidade de cada um, a partir de 0. */
  levels?: number[];
}

export type Block =
  | { kind: 'heading'; level: number; inline: Inline[] }
  | { kind: 'paragraph'; inline: Inline[] }
  | ListBlock
  | { kind: 'table'; header: Inline[][]; /** Cada linha tem as mesmas colunas do cabeçalho. */ rows: Inline[][][] }
  | { kind: 'code'; text: string }
  | { kind: 'quote'; inline: Inline[] }
  | { kind: 'rule' };

const HEADING = /^(#{1,6})\s+(.*)$/;
const BULLET = /^\s*[-*+]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const TASK = /^\[([ xX])\]\s+/;
const FENCE = /^\s*(```|~~~)/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const QUOTE = /^\s*>\s?(.*)$/;
const DELIMITER = /^:?-+:?$/;
/** Acima disso a tabela torta sai como parágrafo: completar colunas × linhas travaria a tela com um texto pequeno. */
const MAX_MISSING_CELLS = 2000;

export function parseMarkdown(source: string): Block[] {
  return parseBlocks(source, []);
}

/** Uma instância por resposta. Só reutiliza blocos separados por uma linha em branco já terminada. */
export function createMarkdownStream(): (source: string) => Block[] {
  let prefix = '';
  let complete: Block[] = [];
  return (source) => {
    if (!source.startsWith(prefix)) {
      prefix = '';
      complete = [];
    }
    const tail = source.slice(prefix.length);
    const blocks = complete.slice();
    let offset = 0;
    let nextLine = 0;
    let completeBlockCount = complete.length;
    parseBlocks(tail, blocks, (lines, blank) => {
      // O índice no texto original precisa contar os dois caracteres de CRLF.
      while (nextLine <= blank) {
        offset += lines[nextLine]!.length;
        nextLine++;
        offset += tail.startsWith('\r\n', offset) ? 2 : 1;
      }
      completeBlockCount = blocks.length;
    });
    if (offset) {
      prefix = source.slice(0, prefix.length + offset);
      complete = blocks.slice(0, completeBlockCount);
    }
    return blocks;
  };
}

function parseBlocks(source: string, blocks: Block[], onBlank?: (lines: string[], index: number) => void): Block[] {
  const lines = source.split(/\r\n?|\n/);
  const at = (index: number): string => lines[index] ?? '';
  let i = 0;
  while (i < lines.length) {
    const line = at(i);
    if (!line.trim()) {
      if (i < lines.length - 1) onBlank?.(lines, i);
      i++;
      continue;
    }
    const fence = FENCE.exec(line)?.[1];
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !at(i).trim().startsWith(fence)) body.push(at(i++));
      i++;
      blocks.push({ kind: 'code', text: body.join('\n') });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      const text = (heading[2] ?? '').replace(/\s#+\s*$/, '');
      blocks.push({ kind: 'heading', level: (heading[1] ?? '#').length, inline: parseInline(text) });
      i++;
      continue;
    }
    if (RULE.test(line)) {
      blocks.push({ kind: 'rule' });
      i++;
      continue;
    }
    if (QUOTE.test(line)) {
      const body: string[] = [];
      while (i < lines.length && QUOTE.test(at(i))) body.push(QUOTE.exec(at(i++))?.[1] ?? '');
      blocks.push({ kind: 'quote', inline: parseInline(body.join(' ')) });
      continue;
    }
    if (isTable(line, at(i + 1))) {
      const start = i;
      const columns = cells(at(i + 1)).length;
      const header = cells(line, columns);
      const rows: string[][] = [];
      let missing = 0;
      i += 2;
      while (i < lines.length && at(i).trim() && !isBlockStart(at(i))) {
        const row = cells(at(i++), columns);
        missing += Math.max(0, header.length - row.length);
        // O que passa da última coluna fica nela: nenhum texto some.
        const last = row.splice(header.length - 1).filter(Boolean).join(' | ');
        rows.push([...row, last]);
      }
      if (missing > MAX_MISSING_CELLS) blocks.push({ kind: 'paragraph', inline: parseInline(lines.slice(start, i).map((l) => l.trim()).join('\n')) });
      else blocks.push({ kind: 'table', header: header.map(parseInline), rows: rows.map((row) => header.map((_, column) => parseInline(row[column] ?? ''))) });
      continue;
    }
    const ordered = NUMBERED.test(line);
    if (ordered || BULLET.test(line)) {
      const pattern = ordered ? NUMBERED : BULLET;
      const items: string[] = [];
      const levels: number[] = [];
      const indents: number[] = [];
      while (i < lines.length && at(i).trim()) {
        const item = pattern.exec(at(i))?.[1];
        if (item !== undefined) {
          items.push(item);
          levels.push(nest(indents, at(i)));
        }
        // Linha sem marcador continua o item de cima.
        else if (items.length && !isBlockStart(at(i))) items[items.length - 1] += ' ' + at(i).trim();
        else break;
        i++;
      }
      const checked = items.map((item) => {
        const box = TASK.exec(item)?.[1];
        return box === undefined ? null : box !== ' ';
      });
      const inline = items.map((item) => parseInline(item.replace(TASK, '')));
      blocks.push({ kind: 'list', ordered, items: inline, ...(checked.some((c) => c !== null) && { checked }), ...(levels.some(Boolean) && { levels }) });
      continue;
    }
    const body: string[] = [];
    // Dois espaços no fim da linha são uma quebra dentro do parágrafo.
    while (i < lines.length && at(i).trim() && !isBlockStart(at(i)) && !isTable(at(i), at(i + 1))) body.push(at(i).trim() + (/ {2}$/.test(at(i++)) ? '\n' : ' '));
    blocks.push({ kind: 'paragraph', inline: parseInline(body.join('').trimEnd()) });
  }
  return blocks;
}

function isBlockStart(line: string): boolean {
  return [HEADING, BULLET, NUMBERED, FENCE, RULE, QUOTE].some((re) => re.test(line));
}

/** Uma linha com barras é cabeçalho quando a de baixo é a de traços, com as mesmas colunas. */
function isTable(line: string, next: string): boolean {
  if (!line.includes('|') || !next.includes('|') || isBlockStart(line)) return false;
  const dashes = cells(next);
  return dashes.every((cell) => DELIMITER.test(cell)) && dashes.length === cells(line, dashes.length).length;
}

/**
 * As células de uma linha. A barra dentro de `código` não divide, mas uma crase solta pode casar com a de outra
 * célula e juntar as duas: se a conta não fecha com `columns`, vale a regra do GFM, que divide em toda barra sem escape.
 */
function cells(line: string, columns?: number): string[] {
  const inner = line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
  const parts = splitCells(inner, true);
  return columns === undefined || parts.length === columns ? parts : splitCells(inner, false);
}

/** Como no CommonMark, uma sequência de crases só fecha com outra do mesmo tamanho. */
function splitCells(inner: string, keepCode: boolean): string[] {
  // Onde está a última sequência de cada tamanho: sem fecho adiante, nem procura, e a leitura segue linear.
  const last = new Map<number, number>();
  if (keepCode) for (const { 0: run, index } of inner.matchAll(/`+/g)) last.set(run.length, index);
  const parts: string[] = [];
  const token = /\\[|`]|`+|\|/g;
  let start = 0;
  for (let match = token.exec(inner); match; match = token.exec(inner)) {
    const [text] = match;
    if (text === '|') {
      parts.push(inner.slice(start, match.index));
      start = token.lastIndex;
    } else if (text.startsWith('`') && (last.get(text.length) ?? -1) > match.index) {
      const run = /`+/g;
      run.lastIndex = token.lastIndex;
      while (run.exec(inner)?.[0].length !== text.length);
      token.lastIndex = run.lastIndex;
    }
  }
  parts.push(inner.slice(start));
  return parts.map((cell) => cell.trim().replaceAll('\\|', '|'));
}

/** A profundidade do item pelo recuo: dois espaços a mais que o de cima o põem dentro dele. */
function nest(indents: number[], line: string): number {
  const indent = (/^\s*/.exec(line)?.[0] ?? '').replaceAll('\t', '    ').length;
  while (indents.length > 1 && indent < indents.at(-1)!) indents.pop();
  if (!indents.length || indent >= indents.at(-1)! + 2) indents.push(indent);
  else if (indents.length === 1) indents[0] = Math.min(indents[0]!, indent);
  return indents.length - 1;
}

export interface ListNode {
  item: Inline[];
  checked: boolean | null;
  children: ListNode[];
}

/** Os itens da lista em árvore, para a tela e o PDF aninharem. */
export function listTree(list: ListBlock): ListNode[] {
  const roots: ListNode[] = [];
  const path: ListNode[] = [];
  list.items.forEach((item, i) => {
    const level = list.levels?.[i] ?? 0;
    const node: ListNode = { item, checked: list.checked?.[i] ?? null, children: [] };
    (path[level - 1]?.children ?? roots).push(node);
    path.splice(level, path.length, node);
  });
  return roots;
}

/** O que o app escapa ao gravar uma fala no `transcricao.md`. */
const ESCAPED = /\\([\\[`#>~\-+*_=.)])|&(lt|amp);/g;
const INLINE = /(\\[\\[`#>~\-+*_=.)])|`([^`]+)`|\[([^\]]+)\]\(([^()\s]+)\)|==([^=]+)==|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_/g;

export function parseInline(text: string): Inline[] {
  const parts: Inline[] = [];
  const plain = (raw: string) => raw.replace(ESCAPED, (_, char?: string, entity?: string) => char ?? (entity === 'lt' ? '<' : '&'));
  const add = (raw: string) => {
    const previous = parts.at(-1);
    if (previous?.kind === 'text') previous.text += plain(raw);
    else parts.push({ kind: 'text', text: plain(raw) });
  };
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    if (match.index > last) add(text.slice(last, match.index));
    const [, escaped, code, link, href, mark, strong, strongU, em, emU] = match;
    if (escaped !== undefined) add(escaped);
    else if (code !== undefined) parts.push({ kind: 'code', text: code });
    else if (link !== undefined) parts.push({ kind: 'link', text: plain(link), href });
    else if (mark !== undefined) parts.push({ kind: 'mark', text: plain(mark) });
    else if ((strong ?? strongU) !== undefined) parts.push({ kind: 'strong', text: plain(strong ?? strongU ?? '') });
    else parts.push({ kind: 'em', text: plain(em ?? emU ?? '') });
    last = match.index + match[0].length;
  }
  if (last < text.length) add(text.slice(last));
  return parts;
}

/** Texto do primeiro título de nível 1, se o documento começar por um. */
export function documentTitle(blocks: Block[]): string | null {
  const first = blocks[0];
  return first?.kind === 'heading' && first.level === 1 ? first.inline.map((p) => p.text).join('') : null;
}
