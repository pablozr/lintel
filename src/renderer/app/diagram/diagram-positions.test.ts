import { beforeAll, describe, expect, it } from 'vitest';
import { parseDiagram } from '../../../shared/diagram';
import { findOverlaps, layoutDiagram, overlap, titleBox, type DiagramLayout } from './diagram-layout';
import { applyPositions, isDrag, moveNode, nudgeNode } from './diagram-positions';

const MMD = `flowchart LR
  loja["Loja virtual"]:::client
  subgraph nuvem["Servidor da empresa"]
    api["API de pedidos"]:::service
    banco["PostgreSQL"]:::db
  end
  correio["Serviço de e-mail"]:::external
  loja -->|"cria pedidos"| api
  api -->|"lê e grava"| banco
  api -->|"envia"| correio
`;

const layout = (source: string) => layoutDiagram(parseDiagram(source).diagram);
const node = (l: DiagramLayout, id: string) => l.nodes.find((n) => n.node.id === id)!;
const edge = (l: DiagramLayout, from: string, to: string) => l.edges.find((e) => e.from === from && e.to === to)!;
const inside = (a: DiagramLayout['nodes'][number], g: DiagramLayout['groups'][number]) =>
  a.x >= g.x && a.y >= g.y && a.x + a.width <= g.x + g.width && a.y + a.height <= g.y + g.height;

describe('posições por cima do layout', () => {
  let base: DiagramLayout;
  beforeAll(async () => (base = await layout(MMD)));

  it('sem posições, é o mesmo desenho; ids que sumiram não contam', () => {
    expect(applyPositions(base, {}).layout).toBe(base);
    expect(applyPositions(base, { sumiu: { x: 1, y: 1 } }).layout).toBe(base);
  });

  it('move a caixa, refaz só as setas dela e não mexe nas outras', () => {
    const { x, y } = node(base, 'loja');
    const { layout: moved, shift } = applyPositions(base, { loja: { x, y: y + 200 } });
    expect(shift).toEqual({ x: 0, y: 0 });
    expect(node(moved, 'loja').y).toBe(y + 200);
    expect(edge(moved, 'api', 'banco')).toBe(edge(base, 'api', 'banco'));
    const arrow = edge(moved, 'loja', 'api');
    expect(arrow.path).not.toBe(edge(base, 'loja', 'api').path);
    expect(arrow.arrow).toMatch(/^M.+Z$/);
    expect(moved.height).toBeGreaterThanOrEqual(y + 200 + node(moved, 'loja').height);
    expect(arrow.label.lines).toEqual(['cria pedidos']);
    expect(findOverlaps(moved)).toEqual([]);
  });

  it('o grupo cresce para conter o nó que andou dentro dele', () => {
    const { x, y } = node(base, 'banco');
    const { layout: moved } = applyPositions(base, { banco: { x: x + 40, y: y + 150 } });
    const group = moved.groups[0]!;
    expect(inside(node(moved, 'banco'), group)).toBe(true);
    expect(inside(node(moved, 'api'), group)).toBe(true);
    expect(findOverlaps(moved)).toEqual([]);
  });

  it('nada fica em coordenada negativa: o desenho inteiro desliza', () => {
    const { layout: moved, shift } = applyPositions(base, { loja: { x: -300, y: -100 } });
    expect(shift.x).toBeGreaterThan(0);
    expect(node(moved, 'loja').x).toBe(shift.x - 300);
    for (const box of [...moved.nodes, ...moved.groups, ...moved.edges.map((e) => e.label)]) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
    }
    expect(node(moved, 'api').x).toBe(node(base, 'api').x + shift.x);
  });

  it('uma caixa nova onde outra foi posta se afasta; a da pessoa fica', async () => {
    const pinned = { loja: { x: node(base, 'loja').x, y: node(base, 'loja').y + 160 } };
    const next = await layout(`${MMD}  erp["ERP da matriz"]:::external\n  api --> erp\n`);
    // A caixa nova nasce exatamente embaixo da que a pessoa colocou.
    const erp = node(next, 'erp');
    const under = { erp: undefined, loja: { x: erp.x, y: erp.y } };
    for (const positions of [pinned, { loja: under.loja }]) {
      const { layout: moved, shift, ignored } = applyPositions(next, positions);
      expect(ignored).toEqual([]);
      expect(node(moved, 'loja').x - shift.x).toBe(positions.loja.x);
      expect(node(moved, 'loja').y - shift.y).toBe(positions.loja.y);
      expect(findOverlaps(moved)).toEqual([]);
    }
  });

  it('posição que conflita com outra guardada é ignorada ao desenhar', () => {
    const at = { x: 500, y: 500 };
    const { ignored, layout: moved } = applyPositions(base, { loja: at, correio: at });
    expect(ignored).toHaveLength(1);
    expect(findOverlaps(moved)).toEqual([]);
    // As caixas mudaram de tamanho desde que a pessoa arrumou: a que não cabe fica perto de onde ela pôs.
    const near = node(moved, ignored[0]!);
    expect(Math.hypot(near.x - at.x, near.y - at.y)).toBeLessThan(250);
  });

  it('a seta desvia da caixa posta no caminho dela', () => {
    const between = { x: (node(base, 'loja').x + node(base, 'loja').width + node(base, 'api').x) / 2 };
    const { layout: moved } = applyPositions(base, { loja: { x: -700, y: node(base, 'api').y }, correio: { x: between.x - 400, y: node(base, 'api').y } });
    const box = node(moved, 'correio');
    const points = [...edge(moved, 'loja', 'api').path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
    points.slice(1).forEach((p, i) => {
      const q = points[i]!;
      const line = { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), width: Math.abs(p.x - q.x) || 1, height: Math.abs(p.y - q.y) || 1 };
      expect(overlap(line, box)).toBe(false);
    });
  });

  it('soltar em cima de outra caixa ou dentro de um grupo alheio é recusado', () => {
    expect(moveNode(base, {}, 'loja', node(base, 'correio'))).toBeNull();
    const group = base.groups[0]!;
    expect(moveNode(base, {}, 'loja', { x: group.x + 2, y: group.y + 2 })).toBeNull();
    const at = { x: node(base, 'loja').x, y: node(base, 'loja').y + 200 };
    expect(moveNode(base, {}, 'loja', at)).toEqual({ loja: { x: Math.round(at.x), y: Math.round(at.y) } });
  });

  it('o que a tela mostra depois de um deslize volta para as mesmas coordenadas guardadas', () => {
    const first = moveNode(base, {}, 'loja', { x: -200, y: node(base, 'loja').y })!;
    const { layout: moved } = applyPositions(base, first);
    const again = moveNode(base, first, 'loja', node(moved, 'loja'))!;
    expect(again).toEqual(first);
  });

  it('pelo teclado, anda um passo e pula a caixa que está no caminho', () => {
    const down = nudgeNode(base, {}, 'loja', { x: 0, y: 1 })!;
    expect(down['loja']!.y).toBe(Math.round(node(base, 'loja').y + 16));
    const { width } = node(base, 'loja');
    const neighbour = { loja: { x: 0, y: 500 }, correio: { x: width + 16, y: 500 } };
    const jumped = nudgeNode(base, neighbour, 'loja', { x: 1, y: 0 })!;
    expect(jumped['loja']!.x).toBeGreaterThan(neighbour.correio.x + node(base, 'correio').width);
  });

  it('muitos movimentos seguidos nunca deixam uma caixa sobre outra nem fora de onde foi posta', async () => {
    let seed = 7919;
    const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const boxes = Array.from({ length: 9 }, (_, i) => `n${i}["Caixa ${i}"]:::service`);
    const source = `flowchart LR\n  subgraph g["Grupo"]\n    ${boxes.slice(0, 4).join('\n    ')}\n  end\n  ${boxes.slice(4).join('\n  ')}\n${boxes.slice(1).map((_, i) => `  n${Math.floor(i / 2)} -->|"chama o ${i}"| n${i + 1}\n`).join('')}`;
    const many = await layout(source);
    let positions = {};
    let accepted = 0;
    for (let i = 0; i < 40; i++) {
      const { id } = many.nodes[Math.floor(random() * many.nodes.length)]!.node;
      const at = { x: random() * many.width * 1.5 - 100, y: random() * many.height * 1.5 - 100 };
      const { shift: before } = applyPositions(many, positions);
      const next = moveNode(many, positions, id, at);
      if (!next) continue;
      accepted++;
      positions = next;
      const { layout: moved, shift } = applyPositions(many, positions);
      expect(findOverlaps(moved)).toEqual([]);
      for (const e of moved.edges) expect(moved.groups.some((g) => overlap(titleBox(g), e.label))).toBe(false);
      expect(Math.abs(node(moved, id).x - shift.x - (at.x - before.x))).toBeLessThan(1);
    }
    expect(accepted).toBeGreaterThan(10);
  });

  it('um nó sem lugar no grupo cercado não derruba o arranjo inteiro', async () => {
    // Posições gravadas com as caixas de 120×44 de antes; `m1` nunca foi movida.
    const saved = { m0: { x: 255, y: 50 }, cima: { x: 365, y: -48 }, baixo: { x: 365, y: 171 }, esq: { x: 103, y: 62 }, dir: { x: 627, y: 62 } };
    const around = ['cima', 'baixo', 'esq', 'dir'];
    const next = await layout(
      ['flowchart LR', 'subgraph g["Núcleo"]', 'm0["API"]:::service', 'm1["Cache"]:::service', 'end', ...around.map((id) => `${id}["API"]:::external`)].join('\n'),
    );
    const { ignored } = applyPositions(next, saved);
    expect(ignored.length).toBeLessThan(Object.keys(saved).length);
  });

  it('mover uma caixa mantém no arquivo a posição de outra que não coube', () => {
    const { x, y } = node(base, 'loja');
    const saved = { loja: { x, y: y + 200 }, correio: { x: x + 5, y: y + 205 } };
    const before = applyPositions(base, saved);
    expect(before.ignored).toHaveLength(1);
    const api = node(before.layout, 'api');
    const next = moveNode(base, saved, 'api', { x: api.x, y: api.y - 30 }, before);
    expect(next).toMatchObject(saved);
  });

  it('clique não é arraste', () => {
    expect(isDrag(2, 2)).toBe(false);
    expect(isDrag(6, 0)).toBe(true);
  });
});
