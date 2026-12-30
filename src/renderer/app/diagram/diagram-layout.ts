import type { ElkExtendedEdge, ElkNode, LayoutOptions } from 'elkjs/lib/elk-api';
import type { Diagram, DiagramNode } from '../../../shared/diagram';

/** O diagrama com posição (ADR-0012): o elkjs calcula, a tela só desenha. Tudo em coordenadas da raiz. */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface PlacedNode extends Box {
  node: DiagramNode;
  lines: string[];
  /** Quantos nós um grupo recolhido guarda; 0 num nó comum. */
  inside: number;
  /** A segunda linha de uma caixa que junta nós, no lugar de "N itens". */
  detail?: string;
  /** Vizinho de fora do grupo que a vista detalha: desenhado mais discreto. */
  context: boolean;
}
export interface PlacedGroup extends Box {
  id: string;
  label: string;
}
export interface PlacedEdge {
  from: string;
  to: string;
  path: string;
  /** O triângulo na ponta da seta: desenhado, porque `marker` se perde em outros programas. */
  arrow: string;
  label: Box & { lines: string[] };
  /** O grupo que contém as duas pontas, ou null: diz a cor do fundo atrás do rótulo. */
  group: string | null;
}
export interface DiagramLayout {
  /** Para que lado este desenho corre: as posições guardadas valem por direção. */
  direction: Diagram['direction'];
  width: number;
  height: number;
  groups: PlacedGroup[];
  nodes: PlacedNode[];
  edges: PlacedEdge[];
}

/** Medidas que o desenho e o layout precisam ter iguais. */
export const NODE_LINE = 18;
export const NODE_PAD = 13;
/** O quadrado do ícone, à esquerda do texto. */
export const TILE = 26;
export const TILE_X = 9;
/** Do começo do nó até o texto: margem, ícone e respiro. */
export const NODE_TEXT_X = 45;
export const LABEL_LINE = 15;
export const GROUP_HEADER = 34;
export const MARGIN = 16;
/** Largura média de uma letra na Inter, com folga para maiúsculas: ui 13px e caption 12px. */
const NODE_CHAR = 7.4;
export const LABEL_CHAR = 6.2;

const OPTIONS: LayoutOptions = {
  'elk.algorithm': 'layered',
  'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.json.shapeCoords': 'ROOT',
  'elk.json.edgeCoords': 'ROOT',
  'elk.spacing.nodeNode': '32',
  'elk.spacing.edgeNode': '24',
  'elk.spacing.edgeEdge': '16',
  'elk.spacing.edgeLabel': '6',
  'elk.spacing.labelNode': '12',
  'elk.layered.spacing.nodeNodeBetweenLayers': '40',
  'elk.layered.spacing.edgeNodeBetweenLayers': '20',
  'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.padding': `[top=${MARGIN},left=${MARGIN},bottom=${MARGIN},right=${MARGIN}]`,
};

/** Um diagrama com grupos recolhidos: cada um vira um nó só, com o id do grupo. */
export type FoldedDiagram = Diagram & { inside?: Map<string, number>; detail?: Map<string, string>; context?: Set<string> };

/** Troca cada ponta pela caixa que a representa e junta as setas que passam a ligar as mesmas duas. */
export function mergeEdges(edges: Diagram['edges'], home: ReadonlyMap<string, string>): Diagram['edges'] {
  const merged = new Map<string, Diagram['edges']>();
  for (const e of edges) {
    const [from, to] = [home.get(e.from), home.get(e.to)];
    if (from === undefined || to === undefined || from === to) continue;
    const key = `${from} ${to}`;
    merged.set(key, [...(merged.get(key) ?? []), { from, to, label: e.label }]);
  }
  return [...merged.values()].map((same) => (same.length === 1 ? same[0]! : { ...same[0]!, label: `${same.length} ligações` }));
}

/** Recolhe os grupos pedidos e junta as setas que passam a ligar os mesmos dois nós. */
export function foldGroups(diagram: Diagram, closed: ReadonlySet<string>): FoldedDiagram {
  const shut = diagram.groups.filter((g) => closed.has(g.id));
  if (!shut.length) return diagram;
  const home = new Map(diagram.nodes.map((n) => [n.id, n.group !== null && closed.has(n.group) ? n.group : n.id]));
  const members = (id: string) => diagram.nodes.filter((n) => n.group === id);
  return {
    direction: diagram.direction,
    groups: diagram.groups.filter((g) => !closed.has(g.id)),
    nodes: [
      ...diagram.nodes.filter((n) => home.get(n.id) === n.id),
      ...shut.map((g) => ({ id: g.id, label: g.label, kind: 'service' as const, chokepoint: members(g.id).some((n) => n.chokepoint), group: null })),
    ],
    edges: mergeEdges(diagram.edges, home),
    inside: new Map(shut.map((g) => [g.id, members(g.id).length])),
  };
}

/** O diagrama deitado e em pé. Quem mostra escolhe com `pickLayout` o que cabe melhor no espaço. */
export async function layoutBothWays(diagram: FoldedDiagram): Promise<DiagramLayout[]> {
  const other = diagram.direction === 'LR' ? 'TB' : 'LR';
  return [await layoutDiagram(diagram), await layoutDiagram({ ...diagram, direction: other })];
}

/** Cada vista guarda as quatro combinações mais recentes, inclusive cálculos em andamento. */
export function createLayoutCache(calculate = layoutBothWays) {
  let current: Diagram | undefined;
  const recent = new Map<string, Promise<DiagramLayout[]>>();
  return (diagram: Diagram, closed: ReadonlySet<string>) => {
    if (current !== diagram) {
      current = diagram;
      recent.clear();
    }
    const key = JSON.stringify([...closed].sort());
    const hit = recent.get(key);
    if (hit) {
      // Reinserir a chave leva a combinação para o fim da fila.
      recent.delete(key);
      recent.set(key, hit);
      return hit;
    }
    const pending = calculate(foldGroups(diagram, closed));
    recent.set(key, pending);
    if (recent.size > 4) {
      const oldestKey = recent.keys().next().value!;
      recent.delete(oldestKey);
    }
    pending.catch(() => {
      // Uma falha tardia não pode apagar uma tentativa mais nova.
      if (recent.get(key) === pending) recent.delete(key);
    });
    return pending;
  };
}

/** O que fica maior na área; no empate, a direção que o arquiteto pediu (a primeira). */
export function pickLayout(layouts: DiagramLayout[], area: { width: number; height: number }): DiagramLayout {
  const zoom = (l: DiagramLayout) => Math.min(1, area.width / l.width, area.height / l.height);
  return layouts.reduce((best, l) => (zoom(l) > zoom(best) * 1.05 ? l : best));
}

export async function layoutDiagram(diagram: FoldedDiagram): Promise<DiagramLayout> {
  // Mais de 1 MB: só entra quando há um diagrama para mostrar.
  const { default: Elk } = await import('elkjs/lib/elk.bundled.js');
  const lines = new Map(diagram.nodes.map((n) => [n.id, wrap(n.label, 20)]));
  const inside = (id: string) => diagram.inside?.get(id) ?? 0;
  const leaf = (n: DiagramNode): ElkNode => {
    const text = lines.get(n.id)!;
    const width = Math.max(...text.map((l) => l.length), diagram.detail?.get(n.id)?.length ?? 0) * NODE_CHAR + NODE_TEXT_X + NODE_PAD + (n.chokepoint ? 20 : 0);
    return { id: n.id, width: Math.max(120, Math.ceil(width)), height: (text.length + (inside(n.id) ? 1 : 0)) * NODE_LINE + NODE_PAD * 2 };
  };
  const root: ElkNode = {
    id: '$raiz',
    layoutOptions: { ...OPTIONS, 'elk.direction': diagram.direction === 'LR' ? 'RIGHT' : 'DOWN' },
    children: [
      ...diagram.groups.map((g) => ({
        id: g.id,
        layoutOptions: {
          'elk.padding': `[top=${GROUP_HEADER + 6},left=18,bottom=18,right=18]`,
          'elk.nodeSize.constraints': 'MINIMUM_SIZE',
          'elk.nodeSize.minimum': `(${Math.ceil(g.label.length * LABEL_CHAR + 32)}, 60)`,
        },
        children: diagram.nodes.filter((n) => n.group === g.id).map(leaf),
      })),
      ...diagram.nodes.filter((n) => n.group === null).map(leaf),
    ],
    edges: diagram.edges.map((e, i): ElkExtendedEdge => {
      const text = wrap(e.label, 18);
      const width = Math.ceil(Math.max(...text.map((l) => l.length)) * LABEL_CHAR + 8);
      return {
        id: `$seta${i}`,
        sources: [e.from],
        targets: [e.to],
        labels: [{ id: `$rotulo${i}`, text: e.label, width, height: text.length * LABEL_LINE + 4, layoutOptions: { 'elk.edgeLabels.inline': 'true' } }],
      };
    }),
  };

  const done = await new Elk().layout(root);
  const boxes = new Map<string, Box>();
  const visit = (n: ElkNode) => {
    boxes.set(n.id, { x: n.x ?? 0, y: n.y ?? 0, width: n.width ?? 0, height: n.height ?? 0 });
    n.children?.forEach(visit);
  };
  done.children?.forEach(visit);
  const groupOf = new Map(diagram.nodes.map((n) => [n.id, n.group]));
  const edges = new Map((done.edges ?? []).map((e) => [e.id, e]));
  return {
    direction: diagram.direction,
    width: Math.ceil(done.width ?? 0),
    height: Math.ceil(done.height ?? 0),
    groups: diagram.groups.map((g) => ({ ...boxes.get(g.id)!, id: g.id, label: g.label })),
    nodes: diagram.nodes.map((node) => ({
      ...boxes.get(node.id)!,
      node,
      lines: lines.get(node.id)!,
      inside: inside(node.id),
      detail: diagram.detail?.get(node.id),
      context: diagram.context?.has(node.id) ?? false,
    })),
    edges: diagram.edges.map((e, i) => {
      const placed = edges.get(`$seta${i}`);
      const section = placed?.sections?.[0];
      const label = placed?.labels?.[0];
      const points = section ? [section.startPoint, ...(section.bendPoints ?? []), section.endPoint] : [];
      return {
        from: e.from,
        to: e.to,
        path: roundedPath(points),
        arrow: arrowHead(points),
        group: groupOf.get(e.from) === groupOf.get(e.to) ? (groupOf.get(e.from) ?? null) : null,
        label: { x: label?.x ?? 0, y: label?.y ?? 0, width: label?.width ?? 0, height: label?.height ?? 0, lines: wrap(e.label, 18) },
      };
    }),
  };
}

/** Quebra em linhas de até `max` letras, sem cortar palavra. */
export function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  for (const word of text.split(' ')) {
    const last = out.at(-1);
    if (last !== undefined && last.length + word.length + 1 <= max) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}

/** Linhas retas com os cantos arredondados em até 6px. */
export function roundedPath(points: { x: number; y: number }[]): string {
  const [first, ...rest] = points;
  if (!first) return '';
  let d = `M${first.x} ${first.y}`;
  let from = first;
  rest.forEach((corner, i) => {
    const next = rest[i + 1];
    if (!next) {
      d += `L${corner.x} ${corner.y}`;
      return;
    }
    const before = Math.hypot(corner.x - from.x, corner.y - from.y);
    const after = Math.hypot(next.x - corner.x, next.y - corner.y);
    const r = Math.min(6, before / 2, after / 2);
    if (r > 0) {
      const a = { x: corner.x + ((from.x - corner.x) * r) / before, y: corner.y + ((from.y - corner.y) * r) / before };
      const b = { x: corner.x + ((next.x - corner.x) * r) / after, y: corner.y + ((next.y - corner.y) * r) / after };
      d += `L${a.x} ${a.y}Q${corner.x} ${corner.y} ${b.x} ${b.y}`;
    }
    from = corner;
  });
  return d;
}

export function arrowHead(points: { x: number; y: number }[]): string {
  const tip = points.at(-1);
  const before = points.at(-2);
  if (!tip || !before) return '';
  const length = Math.hypot(tip.x - before.x, tip.y - before.y) || 1;
  const [dx, dy] = [(tip.x - before.x) / length, (tip.y - before.y) / length];
  const at = (back: number, side: number) => `${tip.x - dx * back - dy * side} ${tip.y - dy * back + dx * side}`;
  return `M${tip.x} ${tip.y}L${at(8, 4)}L${at(8, -4)}Z`;
}

/** O que ficou por cima de outra coisa: nós, rótulos e grupos que não contêm um ao outro. */
export function findOverlaps(layout: DiagramLayout): string[] {
  const items = [
    ...layout.nodes.map((n) => ({ name: `nó ${n.node.id}`, box: n as Box, group: n.node.group })),
    ...layout.edges.map((e) => ({ name: `rótulo ${e.from}→${e.to}`, box: e.label as Box, group: undefined })),
    ...layout.groups.map((g) => ({ name: `grupo ${g.id}`, box: g as Box, group: g.id })),
  ];
  const out: string[] = [];
  items.forEach((a, i) =>
    items.slice(i + 1).forEach((b) => {
      const isGroup = b.name.startsWith('grupo');
      // Um nó fica dentro do grupo dele, e o rótulo de uma seta pode passar por dentro de um grupo.
      if (isGroup && (a.group === undefined || (a.name.startsWith('nó') && a.group === b.group))) return;
      if (overlap(a.box, b.box)) out.push(`${a.name} sobre ${b.name}`);
    }),
  );
  return out;
}

export function overlap(a: Box, b: Box): boolean {
  const slack = 0.5;
  return (
    a.x + a.width > b.x + slack && b.x + b.width > a.x + slack && a.y + a.height > b.y + slack && b.y + b.height > a.y + slack
  );
}
