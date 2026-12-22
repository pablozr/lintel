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
}
export interface PlacedGroup extends Box {
  id: string;
  label: string;
}
export interface PlacedEdge {
  from: string;
  to: string;
  path: string;
  label: Box & { lines: string[] };
}
export interface DiagramLayout {
  width: number;
  height: number;
  groups: PlacedGroup[];
  nodes: PlacedNode[];
  edges: PlacedEdge[];
}

/** Medidas que o desenho e o layout precisam ter iguais. */
export const NODE_LINE = 18;
export const NODE_PAD = 13;
/** Do começo do nó até o texto: margem, ícone e respiro. */
export const NODE_TEXT_X = 38;
export const LABEL_LINE = 15;
export const GROUP_HEADER = 34;
const MARGIN = 16;
/** Largura média de uma letra na Inter, com folga para maiúsculas: ui 13px e caption 12px. */
const NODE_CHAR = 7.4;
const LABEL_CHAR = 6.7;

const OPTIONS: LayoutOptions = {
  'elk.algorithm': 'layered',
  'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.json.shapeCoords': 'ROOT',
  'elk.json.edgeCoords': 'ROOT',
  'elk.edgeLabels.inline': 'true',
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

export async function layoutDiagram(diagram: Diagram): Promise<DiagramLayout> {
  // Mais de 1 MB: só entra quando há um diagrama para mostrar.
  const { default: Elk } = await import('elkjs/lib/elk.bundled.js');
  const lines = new Map(diagram.nodes.map((n) => [n.id, wrap(n.label, 20)]));
  const leaf = (n: DiagramNode): ElkNode => {
    const text = lines.get(n.id)!;
    const width = Math.max(...text.map((l) => l.length)) * NODE_CHAR + NODE_TEXT_X + NODE_PAD + (n.chokepoint ? 20 : 0);
    return { id: n.id, width: Math.max(120, Math.ceil(width)), height: text.length * NODE_LINE + NODE_PAD * 2 };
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
        labels: [{ id: `$rotulo${i}`, text: e.label, width, height: text.length * LABEL_LINE + 4 }],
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
  const edges = new Map((done.edges ?? []).map((e) => [e.id, e]));
  return {
    width: Math.ceil(done.width ?? 0),
    height: Math.ceil(done.height ?? 0),
    groups: diagram.groups.map((g) => ({ ...boxes.get(g.id)!, id: g.id, label: g.label })),
    nodes: diagram.nodes.map((node) => ({ ...boxes.get(node.id)!, node, lines: lines.get(node.id)! })),
    edges: diagram.edges.map((e, i) => {
      const placed = edges.get(`$seta${i}`);
      const section = placed?.sections?.[0];
      const label = placed?.labels?.[0];
      return {
        from: e.from,
        to: e.to,
        path: section ? roundedPath([section.startPoint, ...(section.bendPoints ?? []), section.endPoint]) : '',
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
function roundedPath(points: { x: number; y: number }[]): string {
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

function overlap(a: Box, b: Box): boolean {
  const slack = 0.5;
  return (
    a.x + a.width > b.x + slack && b.x + b.width > a.x + slack && a.y + a.height > b.y + slack && b.y + b.height > a.y + slack
  );
}
