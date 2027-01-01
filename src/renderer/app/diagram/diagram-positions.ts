import type { NodePositions } from '../../../shared/diagram-positions';
import {
  GROUP_PAD,
  MARGIN,
  arrowHead,
  groupMinWidth,
  groupTop,
  overlap,
  roundedPath,
  titleBox,
  type Box,
  type DiagramLayout,
  type PlacedEdge,
  type PlacedGroup,
  type PlacedNode,
} from './diagram-layout';

/**
 * As caixas que a pessoa moveu, por cima do layout do elk (ADR-0042). Função pura: a posição dela
 * manda, o resto se afasta, e só as setas das caixas que saíram do lugar são refeitas.
 */

export interface Placement {
  layout: DiagramLayout;
  /** Somado às posições guardadas para nada ficar em coordenada negativa. */
  shift: Point;
  /** Posições que não couberam: a caixa fica no lugar livre mais perto, e o arquivo não muda. */
  ignored: string[];
}

interface Point {
  x: number;
  y: number;
}

const GAP = 8;
const SEARCH_STEP = 16;
const SEARCH_RINGS = 100;

export function applyPositions(base: DiagramLayout, positions: NodePositions): Placement {
  const pinned = base.nodes.filter((n) => !n.inside && Object.hasOwn(positions, n.node.id));
  if (!pinned.length) return { layout: base, shift: { x: 0, y: 0 }, ignored: [] };

  const placed = new Map<string, PlacedNode>();
  /** Os grupos inteiros que não têm caixa movida: andam como um bloco só. */
  const whole = new Map<string, PlacedGroup>();
  const ignored: string[] = [];
  const give = (node: PlacedNode, at: Point) => placed.set(node.node.id, { ...node, x: at.x, y: at.y });
  const groups = () => groupBoxes(base, [...placed.values()], whole);

  for (const node of pinned) {
    const box = { ...node, ...positions[node.node.id]! };
    if (fits(box, [...placed.values()], groups(), base)) give(node, box);
    else ignored.push(node.node.id);
  }
  for (const node of pinned.filter((n) => ignored.includes(n.node.id))) {
    const [others, boxes] = [[...placed.values()], groups()];
    const at = nearest({ ...node, ...positions[node.node.id]! }, (box) => fits(box, others, boxes, base));
    if (at) give(node, at);
  }
  const touched = new Set([...placed.values()].map((n) => n.node.group));

  // Primeiro o resto dos grupos que têm caixa movida, para o grupo ganhar a forma final.
  const loose = base.nodes.filter((n) => !placed.has(n.node.id));
  for (const node of loose.filter((n) => n.node.group !== null && touched.has(n.node.group))) {
    const [others, boxes] = [[...placed.values()], groups()];
    const at = nearest(node, (box) => fits(box, others, boxes, base));
    // Cercado, o grupo não tem onde crescer: só ele volta à forma automática, e o resto do arranjo fica.
    if (!at) return without(base, positions, pinned.filter((n) => n.node.group === node.node.group).map((n) => n.node.id));
    give(node, at);
  }
  const units = [
    ...base.groups.filter((g) => !touched.has(g.id)).map((group) => ({ group, box: group as Box })),
    ...loose.filter((n) => n.node.group === null).map((node) => ({ node, box: node as Box })),
  ].sort((a, b) => a.box.x - b.box.x || a.box.y - b.box.y);
  for (const unit of units) {
    const others: Box[] = [...placed.values(), ...groups()];
    const at =
      nearest(unit.box, (box) => others.every((other) => !overlap(grow(box), other))) ??
      // Longe de tudo sempre há lugar: abaixo da última caixa.
      { x: unit.box.x, y: Math.max(...others.map((o) => o.y + o.height)) + GAP * 2 };
    if ('node' in unit) give(unit.node, at);
    else {
      whole.set(unit.group.id, { ...unit.group, x: at.x, y: at.y });
      for (const member of base.nodes.filter((n) => n.node.group === unit.group.id))
        give(member, { x: member.x + at.x - unit.group.x, y: member.y + at.y - unit.group.y });
    }
  }

  const nodes = base.nodes.map((n) => placed.get(n.node.id)!);
  const boxes = groups();
  return finish(base, nodes, boxes, ignored);
}

/** O mesmo arranjo sem as posições de `ids`, que contam como ignoradas. */
function without(base: DiagramLayout, positions: NodePositions, ids: string[]): Placement {
  const rest = Object.fromEntries(Object.entries(positions).filter(([id]) => !ids.includes(id)));
  const placement = applyPositions(base, rest);
  return { ...placement, ignored: [...placement.ignored, ...ids] };
}

/** Cabe ali sem cobrir outra caixa nem um grupo que não é o dela? Vale para o que está na tela. */
export function isFree(layout: DiagramLayout, id: string, at: Point): boolean {
  const node = layout.nodes.find((n) => n.node.id === id);
  if (!node) return false;
  const box = { ...node, ...at };
  return (
    layout.nodes.every((n) => n === node || !overlap(grow(box), n)) &&
    layout.groups.every((g) => g.id === node.node.group || !overlap(grow(box), g))
  );
}

/**
 * A pessoa soltou a caixa em `at` (coordenadas da tela). Devolve as posições novas, ou null se ali
 * ficaria ilegível: em cima de outra, de um grupo alheio, ou sem lugar para o resto.
 */
export function moveNode(
  base: DiagramLayout,
  positions: NodePositions,
  id: string,
  at: Point,
  before = applyPositions(base, positions),
): NodePositions | null {
  if (!isFree(before.layout, id, at)) return null;
  const next = { ...positions, [id]: { x: Math.round(at.x - before.shift.x), y: Math.round(at.y - before.shift.y) } };
  const after = applyPositions(base, next);
  const lost = after.ignored.some((other) => other === id || !before.ignored.includes(other));
  return lost ? null : next;
}

/** Pelo teclado: anda em passos na direção pedida e pula o que estiver no caminho. */
export function nudgeNode(base: DiagramLayout, positions: NodePositions, id: string, direction: Point): NodePositions | null {
  const before = applyPositions(base, positions);
  const node = before.layout.nodes.find((n) => n.node.id === id);
  if (!node) return null;
  for (let step = 1; step <= 40; step++) {
    const at = { x: node.x + direction.x * step * SEARCH_STEP, y: node.y + direction.y * step * SEARCH_STEP };
    const next = moveNode(base, positions, id, at, before);
    if (next) return next;
  }
  return null;
}

/** O ponteiro andou o bastante para ser arraste, e não o clique que escolhe o nó. */
export function isDrag(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) > 4;
}

function grow(box: Box): Box {
  return { x: box.x - GAP, y: box.y - GAP, width: box.width + GAP * 2, height: box.height + GAP * 2 };
}

/** O grupo cresce para conter os nós dele, com as mesmas folgas que o elk usa. */
function around(group: PlacedGroup, members: Box[]): PlacedGroup {
  const x = Math.min(...members.map((n) => n.x)) - GROUP_PAD.side;
  const y = Math.min(...members.map((n) => n.y)) - groupTop(group.lines);
  const width = Math.max(...members.map((n) => n.x + n.width)) + GROUP_PAD.side - x;
  const height = Math.max(...members.map((n) => n.y + n.height)) + GROUP_PAD.side - y;
  return { ...group, x, y, width: Math.max(width, groupMinWidth(group.label)), height: Math.max(height, 60) };
}

function groupBoxes(base: DiagramLayout, nodes: PlacedNode[], whole: ReadonlyMap<string, PlacedGroup>): PlacedGroup[] {
  return base.groups.flatMap((group) => {
    const fixed = whole.get(group.id);
    if (fixed) return [fixed];
    const members = nodes.filter((n) => n.node.group === group.id);
    return members.length ? [around(group, members)] : [];
  });
}

function fits(node: PlacedNode, placed: PlacedNode[], groups: PlacedGroup[], base: DiagramLayout): boolean {
  const home = node.node.group;
  if (placed.some((other) => overlap(grow(node), other))) return false;
  if (groups.some((g) => g.id !== home && overlap(grow(node), g))) return false;
  const group = base.groups.find((g) => g.id === home);
  if (!group) return true;
  const grown = around(group, [node, ...placed.filter((n) => n.node.group === home)]);
  return (
    placed.every((n) => n.node.group === home || !overlap(grown, n)) && groups.every((g) => g.id === home || !overlap(grown, g))
  );
}

let offsets: Point[] | undefined;

/** O lugar livre mais perto de onde a caixa estaria, numa grade. */
function nearest<T extends Box>(box: T, free: (box: T) => boolean): Point | null {
  if (free(box)) return { x: box.x, y: box.y };
  offsets ??= Array.from({ length: (SEARCH_RINGS * 2 + 1) ** 2 }, (_, i) => ({
    x: ((i % (SEARCH_RINGS * 2 + 1)) - SEARCH_RINGS) * SEARCH_STEP,
    y: (Math.floor(i / (SEARCH_RINGS * 2 + 1)) - SEARCH_RINGS) * SEARCH_STEP,
  })).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  for (const offset of offsets) {
    const at = { x: box.x + offset.x, y: box.y + offset.y };
    if (free({ ...box, ...at })) return at;
  }
  return null;
}

/** Refaz as setas das caixas que saíram do lugar e acerta o tamanho do quadro. */
function finish(base: DiagramLayout, nodes: PlacedNode[], groups: PlacedGroup[], ignored: string[]): Placement {
  const byId = new Map(nodes.map((n) => [n.node.id, n]));
  const moved = new Set(nodes.filter((n, i) => n.x !== base.nodes[i]!.x || n.y !== base.nodes[i]!.y).map((n) => n.node.id));
  const titles = groups.map(titleBox);
  const inTheWay = [...nodes.filter((n) => moved.has(n.node.id)), ...titles.filter((_, i) => groups[i]!.x !== base.groups[i]!.x || groups[i]!.y !== base.groups[i]!.y)];
  const redo = new Set(
    base.edges.filter((e) => {
      if (moved.has(e.from) || moved.has(e.to)) return true;
      const lines = segments(pathPoints(e.path));
      return inTheWay.some((box) => overlap(box, e.label) || ('node' in box && lines.some((line) => overlap(line, box))));
    }),
  );
  const labels: Box[] = [...nodes, ...titles, ...base.edges.filter((e) => !redo.has(e)).map((e) => e.label)];
  const pair = (e: PlacedEdge) => [e.from, e.to].sort().join(' ');
  const edges = base.edges.map((edge) => {
    if (!redo.has(edge)) return edge;
    const same = base.edges.filter((e) => pair(e) === pair(edge));
    const [from, to] = [byId.get(edge.from)!, byId.get(edge.to)!];
    // Duas setas entre as mesmas caixas correm lado a lado.
    const offset = (same.indexOf(edge) - (same.length - 1) / 2) * 14;
    const points = route(from, to, nodes.filter((n) => n !== from && n !== to), offset);
    const label = edge.label.width ? placeLabel(edge.label, points, labels) : { ...edge.label, ...points[0]! };
    labels.push(label);
    return {
      ...edge,
      path: roundedPath(points),
      arrow: arrowHead(points),
      label,
    };
  });

  const corners = edges.flatMap((e) => pathPoints(e.path));
  const all: Box[] = [...nodes, ...groups, ...edges.map((e) => e.label), ...corners.map((p) => ({ ...p, width: 0, height: 0 }))];
  const shift = {
    x: Math.max(0, MARGIN - Math.min(...all.map((b) => b.x))),
    y: Math.max(0, MARGIN - Math.min(...all.map((b) => b.y))),
  };
  const move = <T extends Box>(box: T): T => ({ ...box, x: box.x + shift.x, y: box.y + shift.y });
  const still = !shift.x && !shift.y;
  return {
    shift,
    ignored,
    layout: {
      direction: base.direction,
      width: Math.ceil(Math.max(...all.map((b) => b.x + b.width)) + shift.x + MARGIN),
      height: Math.ceil(Math.max(...all.map((b) => b.y + b.height)) + shift.y + MARGIN),
      nodes: still ? nodes : nodes.map(move),
      groups: still ? groups : groups.map(move),
      edges: still
        ? edges
        : edges.map((e) => ({ ...e, path: translate(e.path, shift), arrow: translate(e.arrow, shift), label: move(e.label) })),
    },
  };
}

const PAIR = /(-?\d+(?:\.\d+)?(?:e-?\d+)?) (-?\d+(?:\.\d+)?(?:e-?\d+)?)/g;

function pathPoints(path: string): Point[] {
  return [...path.matchAll(PAIR)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
}

function translate(path: string, by: Point): string {
  return path.replace(PAIR, (_, x: string, y: string) => `${Number(x) + by.x} ${Number(y) + by.y}`);
}

/** Cada trecho reto como uma caixa fina, para ver o que ele atravessa. */
function segments(points: Point[]): Box[] {
  return points.slice(1).map((p, i) => {
    const q = points[i]!;
    return { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), width: Math.abs(p.x - q.x) || 1, height: Math.abs(p.y - q.y) || 1 };
  });
}

/** Rota ortogonal entre duas caixas: a que atravessa menos caixas e é mais curta. */
function route(a: Box, b: Box, obstacles: Box[], offset: number): Point[] {
  const center = (box: Box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  const [from, to] = [center(a), center(b)];
  const right = to.x > from.x;
  const down = to.y > from.y;
  const clamp = (value: number, half: number) => Math.max(-half + 8, Math.min(half - 8, value));
  const ay = from.y + clamp(offset, a.height / 2);
  const by = to.y + clamp(offset, b.height / 2);
  const ax = from.x + clamp(offset, a.width / 2);
  const bx = to.x + clamp(offset, b.width / 2);
  const aSide = right ? a.x + a.width : a.x;
  const bSide = right ? b.x : b.x + b.width;
  const aEnd = down ? a.y + a.height : a.y;
  const bEnd = down ? b.y : b.y + b.height;
  const apartX = right ? bSide > aSide : bSide < aSide;
  const apartY = down ? bEnd > aEnd : bEnd < aEnd;

  const options: Point[][] = [];
  if (apartX) {
    const mid = (aSide + bSide) / 2 + offset;
    options.push([{ x: aSide, y: ay }, { x: mid, y: ay }, { x: mid, y: by }, { x: bSide, y: by }]);
  }
  if (apartY) {
    const mid = (aEnd + bEnd) / 2 + offset;
    options.push([{ x: ax, y: aEnd }, { x: ax, y: mid }, { x: bx, y: mid }, { x: bx, y: bEnd }]);
  }
  // Em L: sai por um lado e entra pelo outro.
  if ((right ? bx > a.x + a.width + 8 : bx < a.x - 8) && (down ? b.y > ay + 8 : b.y + b.height < ay - 8))
    options.push([{ x: aSide, y: ay }, { x: bx, y: ay }, { x: bx, y: bEnd }]);
  if ((down ? by > a.y + a.height + 8 : by < a.y - 8) && (right ? b.x > ax + 8 : b.x + b.width < ax - 8))
    options.push([{ x: ax, y: aEnd }, { x: ax, y: by }, { x: bSide, y: by }]);
  if (!options.length) options.push([from, to]);

  const boxes = [a, b, ...obstacles];
  // Os desvios são milhares num diagrama grande: quem já é mais caro que o melhor nem procura cruzamentos.
  const cost = (points: Point[], limit: number) => {
    const lines = segments(points);
    let total = lines.reduce((sum, s) => sum + s.width + s.height + 20, 0);
    for (const line of lines) {
      if (total >= limit) return Infinity;
      for (const box of boxes) if (overlap(line, box)) total += CROSSING;
    }
    return total;
  };
  const cheapest = (all: Point[][]) => {
    let best = { points: all[0]!, cost: Infinity };
    for (const points of all) {
      const price = cost(points, best.cost);
      if (price < best.cost) best = { points, cost: price };
    }
    return best;
  };
  const direct = cheapest(options);
  if (direct.cost < CROSSING) return simplify(direct.points);
  return simplify(cheapest([direct.points, ...detours(a, b, boxes, { ax, ay, bx, by })]).points);
}

const CROSSING = 10_000;

/** Quando toda rota direta atravessa uma caixa: pelos corredores ao lado delas ou por fora de todas. */
function detours(a: Box, b: Box, boxes: Box[], { ax, ay, bx, by }: { ax: number; ay: number; bx: number; by: number }): Point[][] {
  // Entre duas caixas há pelo menos GAP livre: metade dele sempre passa.
  const beside = [GAP / 2, GAP * 1.5];
  const xs = new Set(boxes.flatMap((o) => beside.flatMap((d) => [o.x - d, o.x + o.width + d])));
  const ys = new Set(boxes.flatMap((o) => beside.flatMap((d) => [o.y - d, o.y + o.height + d])));
  const out: Point[][] = [];
  // Por cada lado da caixa: o ponto na borda e o corredor mais largo que estiver livre.
  const exits = (box: Box, x: number, y: number) =>
    [
      { at: { x: box.x, y }, dx: -1, dy: 0 },
      { at: { x: box.x + box.width, y }, dx: 1, dy: 0 },
      { at: { x, y: box.y }, dx: 0, dy: -1 },
      { at: { x, y: box.y + box.height }, dx: 0, dy: 1 },
    ].flatMap(({ at, dx, dy }) => {
      const outs = [GAP * 1.5, GAP / 2].map((d) => ({ x: at.x + dx * d, y: at.y + dy * d }));
      const open = outs.find((to) => !segments([at, to]).some((s) => boxes.some((o) => overlap(s, o))));
      return open ? [[at, open] as const] : [];
    });
  const ends = exits(b, bx, by);
  for (const [start, first] of exits(a, ax, ay))
    for (const [end, last] of ends) {
      out.push([start, first, { x: first.x, y: last.y }, last, end], [start, first, { x: last.x, y: first.y }, last, end]);
      for (const x of xs) out.push([start, first, { x, y: first.y }, { x, y: last.y }, last, end]);
      for (const y of ys) out.push([start, first, { x: first.x, y }, { x: last.x, y }, last, end]);
    }
  return out;
}

/** Sem pontos repetidos nem no meio de uma reta: a ponta da seta precisa do último trecho. */
function simplify(points: Point[]): Point[] {
  const distinct = points.filter((p, i) => !i || p.x !== points[i - 1]!.x || p.y !== points[i - 1]!.y);
  return distinct.filter((p, i) => {
    const before = distinct[i - 1];
    const after = distinct[i + 1];
    return !before || !after || !((before.x === p.x && p.x === after.x) || (before.y === p.y && p.y === after.y));
  });
}

/** O rótulo no trajeto ou encostado nele, onde não cubra nada; sem lugar ali, no ponto livre mais perto. */
function placeLabel(label: PlacedEdge['label'], points: Point[], taken: Box[]): PlacedEdge['label'] {
  const free = (box: Box) => !taken.some((other) => overlap(box, other));
  const parts = points.slice(1).map((to, i) => ({ from: points[i]!, to, length: Math.hypot(to.x - points[i]!.x, to.y - points[i]!.y) }));
  const total = parts.reduce((sum, s) => sum + s.length, 0);
  const at = (share: number) => {
    let left = total * share;
    const segment = parts.find((s) => (left <= s.length ? true : ((left -= s.length), false))) ?? parts.at(-1)!;
    const t = segment.length ? Math.min(1, left / segment.length) : 0;
    return {
      x: segment.from.x + (segment.to.x - segment.from.x) * t,
      y: segment.from.y + (segment.to.y - segment.from.y) * t,
    };
  };
  const [across, along] = [label.width / 2 + 6, label.height / 2 + 6];
  const candidates = [[0, 0], [0, -along], [0, along], [-across, 0], [across, 0]].flatMap(([dx, dy]) =>
    [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9].map((share) => {
      const p = at(share);
      return { ...label, x: p.x - label.width / 2 + dx!, y: p.y - label.height / 2 + dy! };
    }),
  );
  return candidates.find(free) ?? { ...label, ...nearest(candidates[0]!, free) };
}
