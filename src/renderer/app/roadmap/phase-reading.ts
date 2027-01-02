import type { Block, Inline, ListBlock } from '../../../shared/markdown';

/** Um pedaço do documento. `at` é a posição do primeiro bloco no arquivo: é por ela que a revisão comenta. */
export type PhasePart =
  | { kind: 'markdown'; at: number; blocks: Block[] }
  | { kind: 'goal'; at: number; blocks: Block[] }
  | { kind: 'wave'; at: number; number: number; parallel: boolean; tasks: PhaseTask[] }
  | { kind: 'done'; at: number; items: { text: Block[]; check: Block[]; checked: boolean }[] }
  | { kind: 'requirement'; at: number; id: string; blocks: Block[] }
  | { kind: 'foot'; at: number; blocks: Block[] };

export interface PhaseTask {
  id: string;
  text: Block[];
  after: string[];
  checked: boolean;
}

export interface PhaseFacts {
  at: number;
  /** Com os links do arquivo: o time costuma apontar dali o quadro ou o PR. */
  state: Block[];
  dependsOn: number[];
  adrs: { number: string; href: string }[];
}

export interface PhaseReading {
  /** Null quando o documento não é uma fase, ou não segue o formato: aí ele é todo `markdown`. */
  facts: PhaseFacts | null;
  parts: PhasePart[];
}

const plain = (inline: readonly Inline[]) => inline.map((p) => p.text).join('');
const paragraph = (inline: Inline[]): Block[] => [{ kind: 'paragraph', inline }];

/** Separa o arquivo da fase, escrito para o agente dos devs, no que a tela mostra de outro jeito. O que ela não reconhece fica como está. */
export function readPhase(blocks: readonly Block[]): PhaseReading {
  const facts = readFacts(blocks[0]);
  const parts: PhasePart[] = [];
  const foot: PhasePart[] = [];
  const keep = (at: number, block: Block) => {
    const last = parts.at(-1);
    if (last?.kind === 'markdown' && last.at + last.blocks.length === at) last.blocks.push(block);
    else parts.push({ kind: 'markdown', at, blocks: [block] });
  };
  let section = '';
  for (let i = facts ? 1 : 0; i < blocks.length; i++) {
    const block = blocks[i]!;
    const next = blocks[i + 1];
    const text = block.kind === 'heading' || block.kind === 'paragraph' ? plain(block.inline) : '';
    if (!facts) {
      keep(i, block);
      continue;
    }
    if (block.kind === 'heading') {
      if (block.level <= 2) section = text;
      if (block.level === 2 && text === 'Objetivo' && next?.kind === 'paragraph') {
        parts.push({ kind: 'goal', at: ++i, blocks: [next] });
        continue;
      }
      const wave = section === 'Entra' && block.level === 3 ? /^Onda (\d+)( \(em paralelo\))?$/.exec(text) : null;
      const tasks = wave && next?.kind === 'list' ? readTasks(next) : null;
      if (wave && tasks) {
        parts.push({ kind: 'wave', at: ++i, number: Number(wave[1]), parallel: !!wave[2], tasks });
        continue;
      }
      if (section === 'Requisitos' && block.level === 3 && /^[A-Z]+-\d+$/.test(text)) {
        let end = i + 1;
        while (end < blocks.length && blocks[end]!.kind !== 'heading' && !isGenerated(blocks, end)) end++;
        parts.push({ kind: 'requirement', at: i, id: text, blocks: blocks.slice(i + 1, end) });
        i = end - 1;
        continue;
      }
    }
    const done = section === 'Pronto quando' && block.kind === 'list' ? readDone(block) : null;
    if (done) parts.push({ kind: 'done', at: i, items: done });
    else if ((section === 'Entra' && text.startsWith('Tasks. Marque [x]')) || isGenerated(blocks, i)) foot.push({ kind: 'foot', at: i, blocks: [block] });
    else keep(i, block);
  }
  return { facts, parts: [...parts, ...foot] };
}

function isGenerated(blocks: readonly Block[], at: number): boolean {
  const block = blocks[at];
  return at === blocks.length - 1 && block?.kind === 'paragraph' && plain(block.inline).startsWith('Gerado pelo Lintel');
}

function readFacts(block: Block | undefined): PhaseFacts | null {
  if (block?.kind !== 'paragraph') return null;
  const line = plain(block.inline);
  const found = /^Estado: (.+)\nDepende de: (.+)\nADRs:(.*)$/.exec(line.replace(/[ \t]+$/gm, ''));
  if (!found) return null;
  const list = (text: string) => text.split(',').map((item) => item.trim()).filter(Boolean);
  const phases = found[2] === 'nada' ? [] : list(found[2]!);
  const adrs = list(found[3]!);
  if (!phases.every((n) => /^\d+$/.test(n)) || !adrs.every((n) => /^\d+$/.test(n))) return null;
  return {
    at: 0,
    state: paragraph(slice(block.inline, 'Estado: '.length, line.indexOf('\n'))),
    dependsOn: [...new Set(phases.map(Number))],
    adrs: [...new Set(adrs)].map((number) => ({ number, href: block.inline.find((p) => p.kind === 'link' && p.text === number)?.href ?? '' })),
  };
}

/** O trecho entre duas posições do texto, sem perder link, código ou ênfase. */
function slice(inline: readonly Inline[], from: number, to: number): Inline[] {
  let at = 0;
  return inline.flatMap((part) => {
    const text = part.text.slice(Math.max(0, from - at), Math.max(0, to - at));
    at += part.text.length;
    return text ? [{ ...part, text }] : [];
  });
}

/** Null se algum item não for uma tarefa com código: a lista inteira fica como markdown. */
function readTasks(list: ListBlock): PhaseTask[] | null {
  if (list.levels) return null;
  const tasks = list.items.map((item, i): PhaseTask | null => {
    const [code, ...rest] = item;
    if (code?.kind !== 'strong' || !/^[\w-]+\.$/.test(code.text) || !rest.length) return null;
    const last = rest.at(-1)!;
    const wait = last.kind === 'text' ? /\s*\(depois de ([\w-]+(?:, [\w-]+)*)\)$/.exec(last.text) : null;
    const text = wait ? [...rest.slice(0, -1), { ...last, text: last.text.slice(0, wait.index) }] : rest;
    return { id: code.text.slice(0, -1), text: paragraph(text), after: [...new Set(wait?.[1]!.split(', '))], checked: !!list.checked?.[i] };
  });
  return tasks.every((task) => task !== null) ? tasks : null;
}

function readDone(list: ListBlock): Extract<PhasePart, { kind: 'done' }>['items'] | null {
  if (list.levels) return null;
  const items = list.items.map((item, i) => {
    const at = item.findIndex((p) => p.kind === 'strong' && p.text === 'Verificar:');
    return at > 0 ? { text: paragraph(item.slice(0, at)), check: paragraph([{ kind: 'text', text: 'Como verificar:' }, ...item.slice(at + 1)]), checked: !!list.checked?.[i] } : null;
  });
  return items.every((item) => item !== null) ? items : null;
}
