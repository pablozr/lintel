import type { Diagram, DiagramNode } from '../../../shared/diagram';
import { mergeEdges, type CardItem, type FoldedDiagram } from './diagram-layout';

/**
 * As vistas de um sistema grande (ADR-0048), derivadas do diagrama: a Geral, com cada grupo numa
 * caixa, e o detalhe de cada grupo, com os vizinhos diretos de fora. Nada é guardado, nem nome.
 */

/** Caixas por vista, contando os vizinhos. */
export const VIEW_LIMIT = 12;
/** Até aqui, um diagrama sem grupos abre inteiro. */
const UNGROUPED_LIMIT = 16;
/** Tamanho de cada parte quando faltam grupos: sobra lugar para três vizinhos. */
const PART = 9;
/** Os ids do arquivo começam com letra: com `$` não há como colidir. */
const MORE = '$mais';
const FRAME = '$vista';

/** Um nível de navegação: o sistema, um grupo ou uma parte de um nível grande demais. */
interface Level {
  id: string;
  label: string;
  items: (Level | DiagramNode)[];
  nodes: DiagramNode[];
  /** Quantos itens o nível tinha antes de ser dividido em partes. */
  split?: number;
}

export interface SystemView {
  diagram: FoldedDiagram;
  /** Os ids dos níveis abertos, sem a Geral. */
  path: string[];
  crumbs: string[];
  name: string;
  /** O que a tela precisa dizer sobre o que juntou ou dividiu. */
  notes: string[];
  /** Os nomes juntos em "mais N": a única nota que o arquivo exportado precisa levar. */
  footnote: string;
  /** As caixas que abrem outro nível, e o caminho dele. */
  targets: Map<string, string[]>;
}

/** O diagrama abre pela Geral: há grupos para mostrar fechados, ou nós demais para uma tela. */
export function opensByViews(diagram: Diagram): boolean {
  const { nodes } = diagram;
  // Sem nenhum grupo, as partes "Itens 1–9" leem pior que o diagrama inteiro.
  if (!nodes.some((n) => n.group !== null)) return nodes.length > UNGROUPED_LIMIT;
  if (nodes.length > VIEW_LIMIT) return true;
  // Um grupo que guarda tudo viraria uma Geral de uma caixa só.
  const { nodes: outer } = flattenGroups(diagram);
  return outer.some((n) => n.group !== outer[0]!.group || n.group === null);
}

/** Grupo dentro de grupo vira o de fora: é o que a vista completa (e `posicoes.json`) conhece. */
export function flattenGroups(diagram: Diagram): Diagram {
  if (diagram.groups.every((g) => g.parent === undefined)) return diagram;
  const byId = new Map(diagram.groups.map((g) => [g.id, g]));
  const outermost = (id: string | null) => {
    let found = id === null ? undefined : byId.get(id);
    while (found?.parent !== undefined && byId.has(found.parent)) found = byId.get(found.parent);
    return found?.id ?? null;
  };
  return {
    ...diagram,
    groups: diagram.groups.filter((g) => g.parent === undefined),
    nodes: diagram.nodes.map((n) => ({ ...n, group: outermost(n.group) })),
  };
}

export function systemView(diagram: Diagram, wanted: readonly string[]): SystemView {
  const trails = new Map<Level | DiagramNode, Level[]>();
  const levels = new Map<string, Level>();
  const root = tree(diagram);
  const index = (level: Level, trail: Level[]) => {
    trails.set(level, trail);
    levels.set(level.id, level);
    for (const item of level.items)
      if ('items' in item) index(item, [...trail, level]);
      else trails.set(item, [...trail, level]);
  };
  index(root, []);

  // O nível mais fundo do caminho que ainda existe: o arquivo pode ter mudado com ele aberto.
  const level = wanted.reduceRight<Level | undefined>((found, id) => found ?? levels.get(id), undefined) ?? root;
  const chain = [...trails.get(level)!, level];
  const pathOf = (to: Level) => [...trails.get(to)!.slice(1), to].map((l) => l.id);
  const targets = new Map<string, string[]>();
  const inside = new Map<string, number>();
  const items = new Map<string, CardItem[]>();
  const detail = new Map<string, string>();
  const context = new Set<string>();
  const home = new Map<string, string>();
  const box = (of: Level, group: string | null): DiagramNode => {
    targets.set(of.id, pathOf(of));
    inside.set(of.id, of.nodes.length);
    return { id: of.id, label: of.label, kind: 'service', chokepoint: of.nodes.some((n) => n.chokepoint), group };
  };

  const frame = level === root ? null : FRAME;
  const members = level.items.map((item) => {
    if (!('items' in item)) {
      home.set(item.id, item.id);
      return { ...item, group: frame };
    }
    for (const n of item.nodes) home.set(n.id, item.id);
    items.set(item.id, item.items.map(cardItem));
    return box(item, frame);
  });

  const own = new Set(level.nodes.map((n) => n.id));
  const links = neighbourLinks(diagram, own);
  const outside = diagram.nodes.filter((n) => links.has(n.id));
  let around: Neighbours[] = outside.map((n) => ({ nodes: [n], links: links.get(n.id)! }));
  const slots = VIEW_LIMIT - members.length;
  if (around.length > slots) {
    // Cada vizinho pertence, visto daqui, ao primeiro nível do caminho dele que não contém este.
    const owner = (n: DiagramNode) => [...trails.get(n)!, n].find((step) => !chain.includes(step as Level))!;
    const byOwner = new Map<Level, DiagramNode[]>();
    for (const n of outside) {
      const step = owner(n);
      if ('items' in step) byOwner.set(step, [...(byOwner.get(step) ?? []), n]);
    }
    // Os maiores primeiro, e só até caber: quem cabe solto continua com o nome à vista.
    for (const [of, nodes] of [...byOwner].sort((a, b) => b[1].length - a[1].length)) {
      if (around.length <= slots) break;
      if (nodes.length < 2) continue;
      const taken = new Set(nodes);
      around = [
        ...around.filter((u) => !taken.has(u.nodes[0]!)),
        { of, nodes, links: nodes.reduce((sum, n) => sum + links.get(n.id)!, 0) },
      ];
    }
  }
  let more: DiagramNode[] = [];
  if (around.length > slots) {
    const busiest = [...around].sort((a, b) => b.links - a.links);
    around = busiest.slice(0, slots - 1);
    more = busiest.slice(slots - 1).flatMap((u) => u.nodes);
  }

  const neighbours = around.map(({ of, nodes }) => {
    const id = of?.id ?? nodes[0]!.id;
    context.add(id);
    for (const n of nodes) home.set(n.id, id);
    if (!of) return { ...nodes[0]!, group: null };
    detail.set(id, `${nodes.length} vizinhos`);
    return box(of, null);
  });
  if (more.length) {
    context.add(MORE);
    inside.set(MORE, more.length);
    detail.set(MORE, 'vizinhos');
    for (const n of more) home.set(n.id, MORE);
    neighbours.push({ id: MORE, label: `mais ${more.length}`, kind: 'service', chokepoint: more.some((n) => n.chokepoint), group: null });
  }

  const notes: string[] = [];
  if (level.split) notes.push(`${level.split} itens sem grupos bastantes para ${VIEW_LIMIT} caixas: divididos em partes, na ordem do arquivo.`);
  if (context.size) notes.push('As caixas apagadas são vizinhos de fora.');
  const footnote = more.length ? `Em “mais ${more.length}”: ${more.map((n) => n.label).join(', ')}.` : '';
  if (footnote) notes.push(footnote);

  const crumbs = ['Geral', ...chain.slice(1).map((l) => l.label)];
  return {
    diagram: {
      direction: diagram.direction,
      groups: frame ? [{ id: frame, label: level.label }] : [],
      nodes: [...members, ...neighbours],
      // Seta entre dois vizinhos não é assunto deste nível.
      edges: mergeEdges(
        diagram.edges.filter((e) => own.has(e.from) || own.has(e.to)),
        home,
      ),
      inside,
      items,
      detail,
      context,
    },
    path: level === root ? [] : pathOf(level),
    crumbs,
    name: crumbs.at(-1)!,
    notes,
    footnote,
    targets,
  };
}

function cardItem(item: Level | DiagramNode): CardItem {
  if (!('items' in item)) return item;
  return { label: item.label, kind: 'folder', chokepoint: item.nodes.some((n) => n.chokepoint), count: item.nodes.length };
}

interface Neighbours {
  /** O nível que junta os vizinhos, ou nada quando é um só. */
  of?: Level;
  nodes: DiagramNode[];
  links: number;
}

/** Quantas setas ligam cada nó de fora aos de dentro. */
function neighbourLinks(diagram: Diagram, own: ReadonlySet<string>): Map<string, number> {
  const links = new Map<string, number>();
  for (const { from, to } of diagram.edges) {
    if (own.has(from) === own.has(to)) continue;
    const other = own.has(from) ? to : from;
    links.set(other, (links.get(other) ?? 0) + 1);
  }
  return links;
}

/** Os grupos do arquivo, com quem não cabe em 12 caixas dividido em partes. */
function tree(diagram: Diagram): Level {
  const known = new Set(diagram.groups.map((g) => g.id));
  const home = (group: string | null | undefined) => (group != null && known.has(group) ? group : null);
  const build = (id: string, label: string, group: string | null): Level | null => {
    const items: Level['items'] = [];
    const nodes: DiagramNode[] = [];
    // Na ordem do arquivo: um grupo entra onde está o primeiro nó dele.
    const children = new Map<string, Level | null>();
    for (const node of diagram.nodes) {
      let at = home(node.group);
      let child: string | null = null;
      while (at !== group && at !== null) {
        child = at;
        at = home(diagram.groups.find((g) => g.id === at)!.parent);
      }
      if (at !== group) continue;
      if (child === null) {
        items.push(node);
        nodes.push(node);
      } else if (!children.has(child)) {
        const level = build(child, diagram.groups.find((g) => g.id === child)!.label, child);
        children.set(child, level);
        if (level) {
          items.push(level);
          nodes.push(...level.nodes);
        }
      }
    }
    return nodes.length ? divide({ id, label, items, nodes }, diagram) : null;
  };
  return build('$raiz', 'Geral', null) ?? { id: '$raiz', label: 'Geral', items: [], nodes: [] };
}

function divide(level: Level, diagram: Diagram): Level {
  // Com vizinhos, uma caixa fica reservada para eles.
  const own = new Set(level.nodes.map((n) => n.id));
  const room = neighbourLinks(diagram, own).size ? VIEW_LIMIT - 1 : VIEW_LIMIT;
  let items = level.items;
  if (items.length <= room) return level;
  const count = items.length;
  for (let depth = 0; items.length > room; depth++) {
    const size = PART ** (depth + 1);
    items = Array.from({ length: Math.ceil(items.length / PART) }, (_, i): Level => {
      const part = items.slice(i * PART, (i + 1) * PART);
      return {
        id: `${level.id}$${depth}.${i}`,
        label: `Itens ${i * size + 1}–${Math.min(count, (i + 1) * size)}`,
        items: part,
        nodes: part.flatMap((item) => ('items' in item ? item.nodes : [item])),
      };
    });
  }
  return { ...level, items, split: count };
}
