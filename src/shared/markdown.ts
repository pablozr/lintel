/**
 * Markdown dos artefatos em blocos tipados, para o template montar sem `innerHTML`: o texto vem de
 * agentes e nunca vira HTML. Cobre o que as etapas escrevem: títulos, parágrafos, listas, código,
 * citação, régua, tabelas, tarefas (`- [ ]`), `código`, links, imagens, negrito, itálico e riscado em linha. O resto sai
 * como texto. `==texto==` marca o que veio das notas do usuário (a ata cita as notas assim), para a tela mostrar em
 * outra cor.
 */

import type { Segment } from './word-diff';

export interface Inline {
  kind: 'text' | 'code' | 'strong' | 'em' | 'mark' | 'link' | 'image';
  /** Em `image`, a descrição dela ou, sem descrição, o endereço. */
  text: string;
  /** O destino, só em `link` e `image`. Quem mostra decide se ele abre: o texto vem de agentes. A imagem nunca é baixada. */
  href?: string;
  /** O código, o link ou a imagem está dentro de um negrito. */
  strong?: true;
  /** Está entre `~~`. */
  del?: true;
  /** O mesmo texto em pedaços, com as palavras que saíram (`del`) ou entraram (`ins`). Só no PDF da mudança. */
  words?: { tag: 'del' | 'ins'; segments: Segment[] };
}

export interface ListBlock {
  kind: 'list';
  /** O tipo dos itens de fora; os de dentro podem ter outro, e `numbers` diz qual. */
  ordered: boolean;
  items: Inline[][];
  /** Numa lista com tarefas: feita, por fazer ou null no item comum. */
  checked?: (boolean | null)[];
  /** Numa lista com itens recuados: a profundidade de cada um, a partir de 0. Conta também os níveis que um bloco anterior abriu. */
  levels?: number[];
  /** Numa lista com itens numerados: o número que cada um mostra, ou null no que tem marcador. */
  numbers?: (number | null)[];
}

export type Block =
  | { kind: 'heading'; level: number; inline: Inline[] }
  | { kind: 'paragraph'; inline: Inline[] }
  | ListBlock
  | { kind: 'table'; header: Inline[][]; /** Cada linha tem as mesmas colunas do cabeçalho. */ rows: Inline[][][] }
  | { kind: 'code'; text: string }
  | { kind: 'quote'; blocks: Block[] }
  | { kind: 'rule' };

export const HEADING = /^(#{1,6})\s+(.*)$/s;
/** O número tem até nove dígitos, como no CommonMark: acima disso o navegador não conta. */
const ITEM = /^(\s*)(?:[-*+]|(\d{1,9})[.)])(\s+)(.*)$/s;
export const TASK = /^\[([ xX])\]\s+/;
/** Com outra crase na mesma linha é `código` em linha, não cerca. */
const FENCE = /^(\s*)(`{3,}(?=[^`]*$)|~{3,})/;
export const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const QUOTE = /^\s*>\s?(.*)$/;
/** O sublinhado de um título. Um traço só não conta, ao contrário do CommonMark: é o item que a IA começou a escrever. */
const UNDERLINE = /^ {0,3}(?:(=+)|-{2,})\s*$/;
const DELIMITER = /^:?-+:?$/;
/** Acima disso a tabela torta sai como parágrafo: completar colunas × linhas travaria a tela com um texto pequeno. */
const MAX_MISSING_CELLS = 2000;
/** Uma citação dentro da outra, até aqui; o que passa disso aparece inteiro, com os `>`. */
const MAX_QUOTE_DEPTH = 10;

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

function parseBlocks(source: string, blocks: Block[], onBlank?: (lines: string[], index: number) => void, depth = 0): Block[] {
  const lines = source.split(/\r\n?|\n/);
  const at = (index: number): string => lines[index] ?? '';
  let i = 0;
  /** Nos metadados que abrem o documento entre `---`: os traços do fim não sublinham um título. */
  let metadata = false;
  while (i < lines.length) {
    const line = at(i);
    if (!line.trim()) {
      metadata = false;
      if (i < lines.length - 1) onBlank?.(lines, i);
      i++;
      continue;
    }
    const [, margin = '', fence] = FENCE.exec(line) ?? [];
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !closesFence(at(i), fence)) body.push(dedent(at(i++), margin.length));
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
      metadata = !blocks.length && line.trimEnd() === '---';
      blocks.push({ kind: 'rule' });
      i++;
      continue;
    }
    if (QUOTE.test(line)) {
      const body: string[] = [];
      const deepest = depth === MAX_QUOTE_DEPTH;
      for (; i < lines.length && QUOTE.test(at(i)); i++) body.push(deepest ? at(i).trim() : (QUOTE.exec(at(i))?.[1] ?? ''));
      blocks.push(deepest ? { kind: 'paragraph', inline: parseInline(body.join(' ')) } : { kind: 'quote', blocks: parseBlocks(body.join('\n'), [], undefined, depth + 1) });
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
    const first = ITEM.exec(line);
    if (first) {
      const ordered = first[2] !== undefined;
      const items: string[] = [];
      const levels: number[] = [];
      const numbers: (number | null)[] = [];
      let open: OpenItem[] = [];
      let counted = resumeCount(blocks.at(-1), first);
      const base = nest(counted, first).length;
      while (i < lines.length && at(i).trim()) {
        const item = ITEM.exec(at(i));
        if (item) {
          const path = nest(open, item);
          const count = nest(counted, item);
          // No nível de fora, trocar de número para marcador começa outra lista, e voltar à numeração de antes também.
          if (path.length === 1 && ((item[2] !== undefined) !== ordered || (ordered && count.length < base))) break;
          numbers.push(count.at(-1)!.number);
          items.push(item[4] ?? '');
          levels.push(count.length - 1);
          open = path;
          counted = count;
        }
        // Linha sem marcador continua o item de cima.
        else if (!isBlockStart(at(i))) items[items.length - 1] += ' ' + at(i).trim();
        else break;
        i++;
      }
      const checked = items.map((item) => {
        const box = TASK.exec(item)?.[1];
        return box === undefined ? null : box !== ' ';
      });
      const inline = items.map((item) => parseInline(item.replace(TASK, '')));
      const list: ListBlock = { kind: 'list', ordered, items: inline, ...(checked.some((c) => c !== null) && { checked }), ...(levels.some(Boolean) && { levels }), ...(numbers.some((n) => n !== null) && { numbers }) };
      openItems.set(list, counted);
      blocks.push(list);
      continue;
    }
    const body: string[] = [];
    let underline: RegExpExecArray | null = null;
    while (i < lines.length && at(i).trim()) {
      // Com barra na linha de cima, os traços são de uma tabela torta ou que ainda está chegando.
      underline = body.length && !at(i - 1).includes('|') && !(metadata && at(i).trimEnd() === '---') ? UNDERLINE.exec(at(i)) : null;
      if (underline || isBlockStart(at(i)) || isTable(at(i), at(i + 1))) break;
      // Dois espaços no fim da linha são uma quebra dentro do parágrafo.
      body.push(at(i).trim() + (/ {2}$/.test(at(i++)) ? '\n' : ' '));
    }
    const inline = parseInline(body.join('').trimEnd());
    if (underline) i++;
    blocks.push(underline ? { kind: 'heading', level: underline[1] ? 1 : 2, inline } : { kind: 'paragraph', inline });
  }
  return blocks;
}

/** A cerca de código aberta depois desta linha, ou null. Para quem lê linha a linha, como a comparação de versões. */
export function fenceAfter(open: string | null, line: string): string | null {
  if (open) return closesFence(line, open) ? null : open;
  return FENCE.exec(line)?.[2] ?? null;
}

function isBlockStart(line: string): boolean {
  return [HEADING, ITEM, FENCE, RULE, QUOTE].some((re) => re.test(line));
}

/** A cerca fecha com outra igual ou maior, sozinha na linha. */
function closesFence(line: string, fence: string): boolean {
  const run = line.trim();
  return run.length >= fence.length && run === fence.charAt(0).repeat(run.length);
}

/** Tira do código o recuo que a cerca tinha, e só ele. */
function dedent(line: string, margin: number): string {
  return line.slice(Math.min(margin, line.length - line.trimStart().length));
}

/** Uma linha com barras é cabeçalho quando a de baixo é a de traços, com as mesmas colunas. */
function isTable(line: string, next: string): boolean {
  if (!line.includes('|') || !next.includes('|') || isBlockStart(line)) return false;
  return isDelimiterRow(next) && cells(next).length === cells(line, cells(next).length).length;
}

/** A linha de traços entre o cabeçalho e o corpo de uma tabela. */
export function isDelimiterRow(line: string): boolean {
  return line.includes('|') && cells(line).every((cell) => DELIMITER.test(cell));
}

/**
 * As células de uma linha. A barra dentro de `código` não divide, mas uma crase solta pode casar com a de outra
 * célula e juntar as duas: se a conta não fecha com `columns`, vale a regra do GFM, que divide em toda barra sem escape.
 */
function cells(line: string, columns?: number): string[] {
  const inner = line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
  const parts = splitCells(inner, true);
  const fits = columns === undefined || parts.length === columns ? parts : splitCells(inner, false);
  return fits.map((cell) => cell.trim().replaceAll('\\|', '|'));
}

/** As células de uma linha escrita entre barras, como estão, e onde cada uma começa; null se não for uma. */
export function rowCells(line: string): { text: string; at: number }[] | null {
  const row = /^\s*\|(.*[^\\])\|\s*$/.exec(line);
  if (!row) return null;
  let at = line.indexOf('|') + 1;
  return splitCells(row[1]!, true).map((raw) => {
    const cell = { text: raw.trim(), at: at + raw.length - raw.trimStart().length };
    at += raw.length + 1;
    return cell;
  });
}

/**
 * Procura o fecho de uma sequência de crases a partir de `from`; -1 se não há. Como no CommonMark, ela só fecha com
 * outra do mesmo tamanho.
 */
function backtickCloser(text: string): (from: number, length: number) => number {
  // Onde está a última sequência de cada tamanho: sem fecho adiante, nem procura, e a leitura segue linear.
  const last = new Map<number, number>();
  for (const { 0: run, index } of text.matchAll(/`+/g)) last.set(run.length, index);
  return (from, length) => {
    if ((last.get(length) ?? -1) < from) return -1;
    const run = /`+/g;
    run.lastIndex = from;
    let match = run.exec(text);
    while (match && match[0].length !== length) match = run.exec(text);
    return match?.index ?? -1;
  };
}

function splitCells(inner: string, keepCode: boolean): string[] {
  const closer = keepCode ? backtickCloser(inner) : () => -1;
  const parts: string[] = [];
  const token = /\\[|`]|`+|\|/g;
  let start = 0;
  for (let match = token.exec(inner); match; match = token.exec(inner)) {
    const [text] = match;
    if (text === '|') {
      parts.push(inner.slice(start, match.index));
      start = token.lastIndex;
    } else if (text.startsWith('`')) {
      const close = closer(token.lastIndex, text.length);
      if (close >= 0) token.lastIndex = close + text.length;
    }
  }
  parts.push(inner.slice(start));
  return parts;
}

/** Um item que ainda pode receber outros dentro: onde começa a linha dele, onde começa o texto e que número ele mostra. */
interface OpenItem {
  indent: number;
  content: number;
  number: number | null;
}

/** Acima disso o item fica no último nível: cada um copia o caminho inteiro, e o tempo cresceria com a profundidade. */
const MAX_LIST_DEPTH = 500;

/** Os itens abertos no fim de cada lista: uma linha em branco a divide em blocos, mas não encerra a contagem. */
const openItems = new WeakMap<Block, readonly OpenItem[]>();

const indentOf = (space = '') => space.replaceAll('\t', '    ').length;
const writtenNumber = (item: RegExpExecArray) => (item[2] === undefined ? null : Number(item[2]));

/** A contagem que o item encontra aberta. Se o bloco anterior começou mais recuado, a de fora já se perdeu: vale o número escrito. */
function resumeCount(previous: Block | undefined, item: RegExpExecArray): readonly OpenItem[] {
  const open = (previous && openItems.get(previous)) ?? [];
  return open.length === 1 && indentOf(item[1]) + 2 <= open[0]!.indent ? [] : open;
}

/**
 * Os itens abertos depois deste, que é o último; o tamanho é a profundidade dele. Dois espaços a mais que o de cima
 * o põem dentro dele. Se um é numerado e o outro não, vale a regra do CommonMark: o recuo precisa chegar ao texto do
 * de cima.
 */
function nest(open: readonly OpenItem[], match: RegExpExecArray): OpenItem[] {
  const [line, space = '', , gap = '', text = ''] = match;
  const indent = indentOf(space);
  const written = writtenNumber(match);
  const marker = line.length - space.length - gap.length - text.length;
  const path = open.slice();
  let sibling: OpenItem | undefined;
  while (path.length > 1 && indent < path.at(-1)!.indent) sibling = path.pop();
  const above = path.at(-1);
  const inside = !above || (path.length < MAX_LIST_DEPTH && indent >= ((above.number === null) === (written === null) ? above.indent + 2 : above.content));
  if (!inside) sibling = path.pop();
  path.push({
    // Irmão do de cima: fica o recuo do primeiro, salvo no nível de fora, que aceita começar torto.
    indent: inside ? indent : path.length ? above.indent : Math.min(above.indent, indent),
    content: indent + marker + (gap.length > 4 ? 1 : gap.length),
    number: written === null ? null : sibling && sibling.number !== null ? sibling.number + 1 : written,
  });
  return path;
}

export interface ListNode {
  item: Inline[];
  checked: boolean | null;
  /** O número que o item mostra, ou null no que tem marcador. */
  number: number | null;
  /** A profundidade lida. Passa da que a árvore tem quando o item bate em `MAX_DRAWN_DEPTH`. */
  level: number;
  /** Quantos níveis acima deste ficaram num bloco anterior: o recuo que a árvore não dá. Só nos itens de fora. */
  indent: number;
  children: ListNode[];
}

/**
 * Quantos níveis a tela e o PDF aninham. O que passa disso aparece inteiro, no último: cada nível estreita o texto, e
 * com algumas centenas o Angular estoura a pilha e perde o resto do documento.
 */
const MAX_DRAWN_DEPTH = 10;

/** Os itens da lista em árvore, para a tela e o PDF aninharem. */
export function listTree(list: ListBlock): ListNode[] {
  const roots: ListNode[] = [];
  const path: ListNode[] = [];
  list.items.forEach((item, i) => {
    const level = list.levels?.[i] ?? 0;
    const node: ListNode = { item, checked: list.checked?.[i] ?? null, number: list.numbers?.[i] ?? null, level, indent: 0, children: [] };
    const drawn = Math.min(level, MAX_DRAWN_DEPTH - 1);
    const parent = path[drawn - 1];
    if (!parent) node.indent = drawn;
    (parent?.children ?? roots).push(node);
    path.length = level;
    path[level] = node;
  });
  return roots;
}

/** Itens seguidos do mesmo tipo e nível. `start` é o número do primeiro, e os outros contam a partir dele; null é marcador. */
export interface ListRun {
  start: number | null;
  indent: number;
  nodes: ListNode[];
}

/** Os irmãos de um nível separados em listas: numerar e pôr marcador não cabem na mesma, nem dois níveis. */
export function listRuns(nodes: ListNode[]): ListRun[] {
  const runs: ListRun[] = [];
  for (const node of nodes) {
    const run = runs.at(-1);
    if (run && run.nodes[0]!.level === node.level && (run.start === null) === (node.number === null)) run.nodes.push(node);
    else runs.push({ start: node.number, indent: node.indent, nodes: [node] });
  }
  return runs;
}

/**
 * O que o app escapa ao gravar uma fala no `transcricao.md`, com os pares `]` e `(`, ou um sinal que pode abrir ou
 * fechar uma marca. Os outros escapes do CommonMark ficam como texto: em `Ctrl+\,` a barra é parte do que se escreveu.
 */
const TOKEN = /\\[\\[\]`#>~\-+*_=.()]|&(?:lt|amp);|`+|\*+|_+|=+|~+|(?<!\\)!\[|[[\]]/g;
const ENTITIES: Record<string, string> = { '&lt;': '<', '&amp;': '&' };
/** O til e a cedilha podem vir soltos da letra (`\p{M}`). */
const WORD = /[\p{L}\p{N}\p{M}]/u;
const PUNCTUATION = /[\p{P}\p{S}]/u;
/** Parênteses dentro do destino de um link. O limite, o mesmo do cmark, impede reler o texto a cada `](`. */
const MAX_LINK_PARENS = 32;

type Emphasis = 'mark' | 'strong' | 'em' | 'del';

interface Token {
  kind: 'text' | 'code' | 'link' | 'image';
  text: string;
  /** Onde o texto está escrito, e em quantos caracteres, quando não são os mesmos dele. */
  at: number;
  size?: number;
  href?: string;
  /** Uma sequência de `*`, `_`, `==` ou `~~` que pode abrir ou fechar marca. O que sobra dela em `text` sai como texto. */
  run?: { opens: boolean; closes: boolean; length: number };
  /** As marcas que começam (1) ou terminam (-1) neste pedaço. */
  turns: Record<Emphasis, number>;
}

function token(kind: Token['kind'], text: string, at: number, extra?: Partial<Pick<Token, 'href' | 'run' | 'size'>>): Token {
  return { kind, text, at, turns: { mark: 0, strong: 0, em: 0, del: 0 }, ...extra };
}

/** Um trecho e de onde ele veio na linha: o que fica fora de todos os trechos é sintaxe, que a tela não mostra. */
export interface Piece extends Inline {
  at: number;
  size: number;
}

export function parseInline(text: string): Inline[] {
  const parts: Inline[] = [];
  for (const piece of readInline(text)) {
    const part: Inline & Partial<Piece> = { ...piece };
    delete part.at;
    delete part.size;
    const previous = parts.at(-1);
    if (previous?.kind === part.kind && previous.del === part.del && !['code', 'link', 'image'].includes(part.kind)) previous.text += part.text;
    else parts.push(part);
  }
  return parts;
}

/** Lê as marcas de uma linha em tempo proporcional ao tamanho dela. */
export function readInline(text: string): Piece[] {
  const tokens: Token[] = [];
  /** Onde estão, em `tokens`, os `[` ainda sem par. */
  const brackets: number[] = [];
  const closer = backtickCloser(text);
  const pattern = new RegExp(TOKEN);
  let last = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const [raw] = match;
    const end = pattern.lastIndex;
    if (match.index > last) tokens.push(token('text', text.slice(last, match.index), last));
    if (raw.startsWith('\\')) tokens.push(token('text', raw.slice(1), match.index + 1));
    else if (raw.startsWith('&')) tokens.push(token('text', ENTITIES[raw] ?? raw, match.index, { size: raw.length }));
    else if (raw.startsWith('`')) {
      const close = closer(end, raw.length);
      tokens.push(close < 0 ? token('text', raw, match.index) : token('code', codeText(text.slice(end, close)), end, { size: close - end }));
      if (close >= 0) pattern.lastIndex = close + raw.length;
    } else if (raw === '[' || raw === '![') brackets.push(tokens.push(token('text', raw, match.index)) - 1);
    else if (raw === ']') {
      const open = brackets.pop();
      const target = open === undefined ? null : linkTarget(text, end);
      if (open === undefined || !target) tokens.push(token('text', raw, match.index));
      else {
        const [opener, ...inside] = tokens.splice(open);
        const { href } = target;
        const label = emphasize(inside).map((p) => p.text).join('');
        const from = opener!.at + opener!.text.length;
        if (opener!.text === '[') {
          tokens.push(token('link', label, from, { href, size: match.index - from }));
          // Um link não fica dentro de outro.
          brackets.length = 0;
        } else if (label.trim()) tokens.push(token('image', label, from, { href, size: match.index - from }));
        // O conteúdo embutido no endereço (`data:`) não diz nada a quem lê.
        else if (/^data:/i.test(href)) tokens.push(token('image', 'sem descrição', from, { href, size: 0 }));
        else tokens.push(token('image', href, target.at, { href, size: target.size }));
        pattern.lastIndex = target.end;
      }
    } else tokens.push(token('text', raw, match.index, { run: delimiter(text, match.index, end) }));
    last = pattern.lastIndex;
  }
  if (last < text.length) tokens.push(token('text', text.slice(last), last));
  return emphasize(tokens);
}

/** A quebra de linha vira espaço, e um espaço de cada lado sai: ele só separa a crase de dentro da de fora. */
function codeText(raw: string): string {
  const code = raw.replaceAll('\n', ' ');
  return code.startsWith(' ') && code.endsWith(' ') && /[^ ]/.test(code) ? code.slice(1, -1) : code;
}

/** O `(destino "título")` de um link que começa em `at`. O título não aparece em lugar nenhum, e é descartado. */
function linkTarget(text: string, at: number): { href: string; at: number; size: number; end: number } | null {
  const opening = /\(\s*(?:<([^<>\n]+)>)?/y;
  opening.lastIndex = at;
  const open = opening.exec(text);
  if (!open) return null;
  const start = opening.lastIndex;
  let end = start;
  if (open[1] === undefined) {
    let depth = 0;
    for (; end < text.length && !/\s/.test(text.charAt(end)); end++) {
      const char = text.charAt(end);
      if (char === '\\' && /[()]/.test(text.charAt(end + 1))) end++;
      else if (char === '(' && ++depth > MAX_LINK_PARENS) return null;
      else if (char === ')' && --depth < 0) break;
    }
    if (depth > 0 || end === start) return null;
  }
  const closing = /(?:\s+(?:"[^"]*"|'[^']*'|\([^()]*\)))?\s*\)/y;
  closing.lastIndex = end;
  if (!closing.test(text)) return null;
  const raw = open[1] ?? text.slice(start, end);
  return { href: raw.replace(/\\([()])/g, '$1'), at: open[1] === undefined ? start : start - raw.length - 1, size: raw.length, end: closing.lastIndex };
}

/** O que a sequência entre `start` e `end` pode fazer, pelo que há dos dois lados dela. */
function delimiter(text: string, start: number, end: number): Token['run'] {
  const char = text.charAt(start);
  const length = end - start;
  // Um til só é comum em "~10 min": riscado pede dois.
  if ((char === '=' || char === '~') && length !== 2) return undefined;
  // Letra fora do plano básico ocupa duas posições.
  const before = [...text.slice(Math.max(0, start - 2), start)].at(-1) ?? ' ';
  const after = [...text.slice(end, end + 2)][0] ?? ' ';
  const opens = /\S/.test(after) && (!PUNCTUATION.test(after) || !WORD.test(before));
  // O CommonMark não fecharia em `**Nota:**texto`. Aqui fecha: a intenção é clara, e a tela sempre mostrou assim.
  const closes = /\S/.test(before);
  // `_` dentro de palavra é parte dela: `nome_do_campo`.
  return char === '_' ? { opens: opens && !WORD.test(before), closes: closes && !WORD.test(after), length } : { opens, closes, length };
}

/**
 * Casa as sequências de `*`, `_`, `==` e `~~` como o "process emphasis" do CommonMark. `Inline` não aninha: no trecho com
 * mais de uma marca vale a mais forte, o código, o link e a imagem de dentro guardam só o peso, e o riscado vale para todos.
 */
function emphasize(tokens: Token[]): Piece[] {
  const openers: number[] = [];
  /** Até onde já se procurou, sem achar, quem abre para cada tipo de fecho. Sem isto, o tempo seria quadrático. */
  const searched = new Map<string, number>();
  tokens.forEach((closing, i) => {
    const { run } = closing;
    if (!run) return;
    const key = `${closing.text.charAt(0)}${run.opens}${run.length % 3}`;
    while (run.closes && closing.text) {
      let at = openers.length - 1;
      const floor = searched.get(key) ?? 0;
      while (at >= 0 && openers[at]! >= floor && !pairs(tokens[openers[at]!]!, closing)) at--;
      if (at < 0 || openers[at]! < floor) {
        searched.set(key, i);
        break;
      }
      const from = openers[at]!;
      const opening = tokens[from]!;
      const size = Math.min(2, opening.text.length, closing.text.length);
      const kind = closing.text.startsWith('=') ? 'mark' : closing.text.startsWith('~') ? 'del' : size === 2 ? 'strong' : 'em';
      tokens[from + 1]!.turns[kind]++;
      closing.turns[kind]--;
      opening.text = opening.text.slice(size);
      closing.text = closing.text.slice(size);
      closing.at += size;
      // Quem abriu no meio e não fechou fica como texto.
      openers.length = opening.text ? at + 1 : at;
    }
    if (run.opens && closing.text) openers.push(i);
  });

  const pieces: Piece[] = [];
  const depth: Token['turns'] = { mark: 0, strong: 0, em: 0, del: 0 };
  for (const { kind, text, at, size = text.length, href, turns } of tokens) {
    for (const mark of ['mark', 'strong', 'em', 'del'] as const) depth[mark] += turns[mark];
    if (!text) continue;
    const shown = kind !== 'text' ? kind : depth.mark ? 'mark' : depth.strong ? 'strong' : depth.em ? 'em' : 'text';
    pieces.push({ kind: shown, text, at, size, ...(href !== undefined && { href }), ...(kind !== 'text' && depth.strong > 0 && { strong: true }), ...(depth.del > 0 && { del: true }) });
  }
  return pieces;
}

/** A "regra do três" do CommonMark: em `**a*b**`, o `*` do meio não fecha o `**`. */
function pairs({ text, run: open }: Token, { text: closing, run: close }: Token): boolean {
  if (!open || !close || text.charAt(0) !== closing.charAt(0)) return false;
  const ambiguous = open.closes || close.opens;
  return !ambiguous || (open.length + close.length) % 3 !== 0 || (open.length % 3 === 0 && close.length % 3 === 0);
}

/** Texto do primeiro título de nível 1, se o documento começar por um. */
export function documentTitle(blocks: Block[]): string | null {
  const first = blocks[0];
  return first?.kind === 'heading' && first.level === 1 ? first.inline.map((p) => p.text).join('') : null;
}
