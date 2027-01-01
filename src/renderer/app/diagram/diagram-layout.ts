import type { ElkExtendedEdge, ElkNode, LayoutOptions } from 'elkjs/lib/elk-api';
import type { Diagram, DiagramNode } from '../../../shared/diagram';

/** O diagrama com posição (ADR-0012): o elkjs calcula, a tela só desenha. Tudo em coordenadas da raiz. */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** Uma linha do cartão: um nó de dentro do grupo, ou um subgrupo com a contagem dele. */
export interface CardItem {
  label: string;
  kind: DiagramNode['kind'] | 'folder';
  chokepoint: boolean;
  count?: number;
}
/** O grupo fechado, com o que há dentro dele. */
export interface Card {
  items: CardItem[];
  /** Quantos itens não couberam na lista, e se algum deles é ponto crítico. */
  more: number;
  alert: boolean;
}
export interface PlacedNode extends Box {
  node: DiagramNode;
  lines: string[];
  /** Quantos nós um grupo recolhido guarda; 0 num nó comum. */
  inside: number;
  card?: Card;
  /** A segunda linha de uma caixa que junta nós, no lugar de "N itens". */
  detail?: string;
  /** Vizinho de fora do grupo que a vista detalha: desenhado mais discreto. */
  context: boolean;
}
export interface PlacedGroup extends Box {
  id: string;
  label: string;
  /** O título quebrado para caber na largura do grupo mais estreito. */
  lines: string[];
}
export interface PlacedEdge {
  from: string;
  to: string;
  path: string;
  /** O triângulo na ponta da seta: desenhado, porque `marker` se perde em outros programas. */
  arrow: string;
  label: Box & { lines: string[] };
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
/** Todo texto do desenho: a 85%, o menor zoom em que ele abre, são 11px. */
const TEXT = 13;
export const NODE_W = 176;
const NODE_MIN_H = 48;
export const NODE_LINE = 16;
/** O quadrado do ícone, à esquerda do texto. */
export const TILE = 28;
export const TILE_X = 10;
/** Do começo do nó até o texto: margem, ícone e respiro. */
export const NODE_TEXT_X = 48;
export const CARD_W = 212;
export const CARD_HEAD = 42;
export const CARD_ROW = 22;
export const CARD_PAD = 16;
/** O sinal de que o cartão abre, depois da contagem. */
export const CARD_OPEN = 16;
const CARD_ITEMS = 3;
export const LABEL_LINE = 16;
const LABEL_W = 118;
/** Do contorno do grupo até as caixas dele. */
export const GROUP_PAD = { top: 42, side: 18 };
const TITLE_W = 165;
export const MARGIN = 16;

const OPTIONS: LayoutOptions = {
  'elk.algorithm': 'layered',
  'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.json.shapeCoords': 'ROOT',
  'elk.json.edgeCoords': 'ROOT',
  'elk.spacing.nodeNode': '28',
  'elk.spacing.edgeNode': '20',
  'elk.spacing.edgeEdge': '14',
  'elk.spacing.edgeLabel': '4',
  'elk.layered.spacing.nodeNodeBetweenLayers': '28',
  'elk.layered.spacing.edgeNodeBetweenLayers': '18',
  'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
  // A seta sai da altura em que chega: sem isso, caixas de alturas diferentes dão um degrau em cada uma.
  'elk.layered.nodePlacement.networkSimplex.nodeFlexibility.default': 'PORT_POSITION',
  // Sem passar do canto arredondado da caixa.
  'elk.spacing.portsSurrounding': '[top=14,left=14,bottom=14,right=14]',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.padding': `[top=${MARGIN},left=${MARGIN},bottom=${MARGIN},right=${MARGIN}]`,
};

/** Um diagrama com grupos recolhidos: cada um vira um nó só, com o id do grupo. */
export type FoldedDiagram = Diagram & {
  inside?: Map<string, number>;
  /** O que cada cartão lista. Sem isso, a caixa que junta nós é uma caixa comum. */
  items?: Map<string, CardItem[]>;
  detail?: Map<string, string>;
  context?: Set<string>;
};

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
    items: new Map(shut.map((g) => [g.id, members(g.id)])),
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
  const inside = (id: string) => diagram.inside?.get(id) ?? 0;
  const lines = new Map(
    diagram.nodes.map((n) => {
      const card = diagram.items?.has(n.id);
      const room = card ? CARD_W - 2 * CARD_PAD - 8 - CARD_OPEN - textWidth(String(inside(n.id)), TEXT) : NODE_W - NODE_TEXT_X - (n.chokepoint ? 28 : 8);
      return [n.id, wrapWidth(n.label, room, TEXT, true)];
    }),
  );
  const trunks = trunksOf(diagram.edges);
  const cards = new Map([...(diagram.items ?? [])].map(([id, items]) => [id, cardOf(items)]));
  const ports = (id: string) => [...new Set(trunks.flatMap((t) => (t?.from === id ? [t.port] : [])))].map((port) => ({ id: port, width: 0, height: 0 }));
  const leaf = (n: DiagramNode): ElkNode => {
    const text = lines.get(n.id)!.length + (diagram.detail?.has(n.id) ? 1 : 0);
    const card = cards.get(n.id);
    if (card) {
      const list = card.items.length * CARD_ROW + (card.more ? 20 : 0);
      return { id: n.id, ports: ports(n.id), width: CARD_W, height: CARD_HEAD + (text - 1) * NODE_LINE + CARD_PAD + list + 6 };
    }
    return { id: n.id, ports: ports(n.id), width: NODE_W, height: Math.max(NODE_MIN_H, text * NODE_LINE + 16) };
  };
  const root: ElkNode = {
    id: '$raiz',
    layoutOptions: {
      ...OPTIONS,
      'elk.direction': diagram.direction === 'LR' ? 'RIGHT' : 'DOWN',
      // Inteiro, as setas do mesmo nó saem juntas para não virar um emaranhado; numa vista, só as de mesmo rótulo.
      'elk.layered.mergeEdges': diagram.context ? 'false' : 'true',
    },
    children: [
      ...diagram.groups.map((g) => ({
        id: g.id,
        layoutOptions: {
          'elk.padding': `[top=${groupTop(titleLines(g.label))},left=${GROUP_PAD.side},bottom=${GROUP_PAD.side},right=${GROUP_PAD.side}]`,
          'elk.nodeSize.constraints': 'MINIMUM_SIZE',
          'elk.nodeSize.minimum': `(${groupMinWidth(g.label)}, 60)`,
        },
        children: diagram.nodes.filter((n) => n.group === g.id).map(leaf),
      })),
      ...diagram.nodes.filter((n) => n.group === null).map(leaf),
    ],
    edges: diagram.edges.map((e, i): ElkExtendedEdge => {
      const text = wrapWidth(e.label, LABEL_W, TEXT);
      const width = Math.ceil(Math.max(...text.map((l) => textWidth(l, TEXT))) + 12);
      const label = { id: `$rotulo${i}`, text: e.label, width, height: text.length * LABEL_LINE + 4, layoutOptions: { 'elk.edgeLabels.inline': 'true' } };
      return { id: `$seta${i}`, sources: [trunks[i]?.port ?? e.from], targets: [e.to], labels: e.label ? [label] : [] };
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
    direction: diagram.direction,
    width: Math.ceil(done.width ?? 0),
    height: Math.ceil(done.height ?? 0),
    groups: diagram.groups.map((g) => ({ ...boxes.get(g.id)!, id: g.id, label: g.label, lines: titleLines(g.label) })),
    nodes: diagram.nodes.map((node) => ({
      ...boxes.get(node.id)!,
      node,
      lines: lines.get(node.id)!,
      inside: inside(node.id),
      card: cards.get(node.id),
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
        label: {
          x: label?.x ?? points[0]?.x ?? 0,
          y: label?.y ?? points[0]?.y ?? 0,
          width: label?.width ?? 0,
          height: label?.height ?? 0,
          lines: e.label ? wrapWidth(e.label, LABEL_W, TEXT) : [],
        },
      };
    }),
  };
}

/** Três setas ou mais do mesmo nó com o mesmo rótulo dizem a mesma coisa: saem num tronco só, e não numa escada. */
function trunksOf(edges: Diagram['edges']): ({ from: string; port: string } | undefined)[] {
  const key = (e: Diagram['edges'][number]) => `$tronco:${e.from}:${e.label}`;
  const count = new Map<string, number>();
  for (const e of edges) count.set(key(e), (count.get(key(e)) ?? 0) + 1);
  return edges.map((e) => (count.get(key(e))! >= 3 ? { from: e.from, port: key(e) } : undefined));
}

function cardOf(items: CardItem[]): Card {
  const shown = items.slice(0, CARD_ITEMS).map(({ label, kind, chokepoint, count }) => {
    const taken = (count ? textWidth(String(count), TEXT) + 8 : 0) + (chokepoint ? 22 : 0);
    return { label: clip(label, CARD_W - 38 - CARD_PAD - taken, TEXT), kind, chokepoint, count };
  });
  const rest = items.slice(CARD_ITEMS);
  return { items: shown, more: rest.length, alert: rest.some((i) => i.chokepoint) };
}

/** O fundo do título de um grupo: passa por cima das setas, e nenhum rótulo pode cair ali. */
export function titleBox(group: PlacedGroup): Box {
  return { x: group.x + GROUP_PAD.side - 5, y: group.y + 12, width: titleWidth(group.label) + 10, height: 19 + (group.lines.length - 1) * NODE_LINE };
}

function titleLines(label: string): string[] {
  return wrapWidth(label, TITLE_W, TEXT, true);
}

function titleWidth(label: string): number {
  return Math.max(...titleLines(label).map((line) => textWidth(line, TEXT, true)));
}

/** Do topo do grupo até a primeira caixa: cresce com as linhas do título. */
export function groupTop(lines: string[]): number {
  return GROUP_PAD.top + (lines.length - 1) * NODE_LINE;
}

/** Título e botão de recolher, lado a lado. */
export function groupMinWidth(label: string): number {
  return Math.ceil(titleWidth(label) + 2 * GROUP_PAD.side + 32);
}

/**
 * Largura do texto na Inter, por classe de letra e arredondada para cima. É conta, e não medida na
 * tela, para o desenho sair igual em qualquer máquina e as posições guardadas continuarem valendo.
 */
export function textWidth(text: string, size: number, bold = false): number {
  let em = 0;
  for (const char of text) {
    // Acento separado da letra não ocupa largura.
    if (/\p{M}/u.test(char)) continue;
    if (/[ijlI1.,:;'|!()[\]]/.test(char)) em += 0.34;
    else if (/[ftr\s/-]/.test(char)) em += 0.42;
    else if (/[mwMW@%]/.test(char)) em += 0.94;
    else if (/\p{Lu}/u.test(char)) em += 0.74;
    else if (/\p{Extended_Pictographic}/u.test(char)) em += 1.4;
    else em += char.codePointAt(0)! < 0x1100 ? 0.62 : 1.05;
  }
  return em * size * (bold ? 1.04 : 1);
}

const SEGMENTER = new Intl.Segmenter('pt-BR');

/** As letras como se leem: o acento separado e o emoji composto não se partem. */
function letters(text: string): string[] {
  return [...SEGMENTER.segment(text)].map((s) => s.segment);
}

/** Quebra pela largura; a palavra que sozinha não cabe é partida, porque a caixa não cresce para o lado. */
export function wrapWidth(text: string, width: number, size: number, bold = false): string[] {
  const fits = (line: string) => textWidth(line, size, bold) <= width;
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && fits(`${line} ${word}`)) {
      line += ` ${word}`;
      continue;
    }
    if (line) out.push(line);
    line = '';
    for (const char of letters(word)) {
      if (line && !fits(line + char)) {
        out.push(line);
        line = '';
      }
      line += char;
    }
  }
  return [...out, line];
}

function clip(text: string, width: number, size: number): string {
  if (textWidth(text, size) <= width) return text;
  let cut = '';
  for (const char of letters(text)) {
    if (textWidth(`${cut}${char}…`, size) > width) break;
    cut += char;
  }
  return `${cut.trimEnd()}…`;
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
