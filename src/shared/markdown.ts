/**
 * Markdown dos artefatos em blocos tipados, para o template montar sem `innerHTML`: o texto vem de
 * agentes e nunca vira HTML. Cobre o que as etapas escrevem: títulos, parágrafos, listas, código,
 * citação, régua, tarefas (`- [ ]`), `código`, links, negrito e itálico em linha. O resto sai como texto. `==texto==` marca o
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

export type Block =
  | { kind: 'heading'; level: number; inline: Inline[] }
  | { kind: 'paragraph'; inline: Inline[] }
  | { kind: 'list'; ordered: boolean; items: Inline[][]; /** Numa lista com tarefas: feita, por fazer ou null no item comum. */ checked?: (boolean | null)[] }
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
    const ordered = NUMBERED.test(line);
    if (ordered || BULLET.test(line)) {
      const pattern = ordered ? NUMBERED : BULLET;
      const items: string[] = [];
      while (i < lines.length && at(i).trim()) {
        const item = pattern.exec(at(i))?.[1];
        if (item !== undefined) items.push(item);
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
      blocks.push({ kind: 'list', ordered, items: inline, ...(checked.some((c) => c !== null) && { checked }) });
      continue;
    }
    const body: string[] = [];
    // Dois espaços no fim da linha são uma quebra dentro do parágrafo.
    while (i < lines.length && at(i).trim() && !isBlockStart(at(i))) body.push(at(i).trim() + (/ {2}$/.test(at(i++)) ? '\n' : ' '));
    blocks.push({ kind: 'paragraph', inline: parseInline(body.join('').trimEnd()) });
  }
  return blocks;
}

function isBlockStart(line: string): boolean {
  return [HEADING, BULLET, NUMBERED, FENCE, RULE, QUOTE].some((re) => re.test(line));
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
