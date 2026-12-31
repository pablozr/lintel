import { describe, expect, it } from 'vitest';
import { parseDiagram, type Diagram } from '../../../shared/diagram';
import { findOverlaps, layoutDiagram } from './diagram-layout';
import { flattenGroups, opensByViews, systemView, VIEW_LIMIT, type SystemView } from './system-views';

const node = (id: string, label = `Serviço ${id}`) => `${id}["${label}"]:::service`;
const group = (id: string, ...body: string[]) => [`subgraph ${id}["Grupo ${id}"]`, ...body, 'end'].join('\n');
const range = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);
const many = (prefix: string, n: number) => range(prefix, n).map((id) => node(id)).join('\n');
const edge = (from: string, to: string) => `${from} -->|"chama"| ${to}`;
const read = (...lines: string[]): Diagram => {
  const { diagram, errors } = parseDiagram(['flowchart LR', ...lines].join('\n'));
  expect(errors).toEqual([]);
  return diagram;
};

/** Todas as vistas alcançáveis clicando nas caixas a partir da Geral. */
function walk(diagram: Diagram): SystemView[] {
  const seen = new Map<string, SystemView>();
  const visit = (path: readonly string[]) => {
    const view = systemView(diagram, path);
    const key = view.path.join('/');
    if (seen.has(key)) return;
    seen.set(key, view);
    for (const target of view.targets.values()) visit(target);
  };
  visit([]);
  return [...seen.values()];
}
const labels = (view: SystemView) => view.diagram.nodes.map((n) => n.label);
/** Cada nó aparece como ele mesmo em alguma vista, e nenhuma passa do limite. */
function complete(diagram: Diagram): SystemView[] {
  const views = walk(diagram);
  for (const view of views) expect(view.diagram.nodes.length, view.name).toBeLessThanOrEqual(VIEW_LIMIT);
  const shown = new Set(views.flatMap((v) => v.diagram.nodes.filter((n) => !v.diagram.context!.has(n.id)).map((n) => n.id)));
  expect(diagram.nodes.filter((n) => !shown.has(n.id))).toEqual([]);
  return views;
}

const SHOP = () =>
  read(
    node('web', 'Loja'),
    group('vendas', group('catalogo', many('c', 6)), group('pedidos', many('p', 6))),
    group('pag', many('g', 5)),
    group('plat', many('x', 14)),
    edge('web', 'c1'),
    edge('c1', 'g1'),
    edge('c2', 'g1'),
    edge('p1', 'g2'),
    ...range('x', 14).map((id) => edge('g1', id)),
  );

describe('flattenGroups', () => {
  it('devolve o mesmo objeto quando há um nível só', () => {
    const diagram = read(group('a', many('a', 2)), node('s'));
    expect(flattenGroups(diagram)).toBe(diagram);
  });

  it('leva os nós do subgrupo para o grupo de cima, sem perder nenhum', () => {
    const flat = flattenGroups(SHOP());
    expect(flat.groups.map((g) => g.id)).toEqual(['vendas', 'pag', 'plat']);
    expect(flat.nodes.filter((n) => n.group === 'vendas')).toHaveLength(12);
  });
});

describe('systemView', () => {
  it('abre pela Geral sempre que há grupos para separar', () => {
    expect(opensByViews(read(group('a', many('a', 1)), node('s')))).toBe(true);
    expect(opensByViews(read(group('a', many('a', 2)), group('b', many('b', 2))))).toBe(true);
    expect(opensByViews(read(many('a', 3)))).toBe(false);
  });

  it('um grupo que guarda tudo só abre pela Geral acima de 12 nós', () => {
    expect(opensByViews(read(group('a', many('a', 12))))).toBe(false);
    expect(opensByViews(read(group('a', many('a', 13))))).toBe(true);
  });

  it('exceção ao limite de 12: sem nenhum grupo, até 16 nós abrem inteiros', () => {
    for (const n of [13, 16]) expect(opensByViews(read(many('a', n)))).toBe(false);
    expect(opensByViews(read(many('a', 17)))).toBe(true);
    // Basta um grupo para o limite voltar a valer.
    expect(opensByViews(read(group('g', many('g', 2)), many('a', 11)))).toBe(true);
  });

  it('a Geral mostra cada grupo como uma caixa, os soltos, e soma as setas', () => {
    const view = systemView(SHOP(), []);
    expect(view.name).toBe('Geral');
    expect(view.diagram.nodes.map((n) => n.id).sort()).toEqual(['pag', 'plat', 'vendas', 'web']);
    expect(view.diagram.inside!.get('vendas')).toBe(12);
    expect(view.diagram.edges).toContainEqual({ from: 'vendas', to: 'pag', label: '3 ligações' });
    expect(view.diagram.edges).toContainEqual({ from: 'web', to: 'vendas', label: 'chama' });
    expect(view.diagram.groups).toEqual([]);
  });

  it('o cartão lista os itens diretos, com a contagem do subgrupo; vizinhos juntos não viram cartão', () => {
    const view = systemView(SHOP(), []);
    expect(view.diagram.items!.get('vendas')).toMatchObject([
      { label: 'Grupo catalogo', kind: 'folder', count: 6 },
      { label: 'Grupo pedidos', kind: 'folder', count: 6 },
    ]);
    expect(view.diagram.items!.get('pag')).toHaveLength(5);
    expect(view.diagram.items!.has('web')).toBe(false);
    expect(systemView(SHOP(), ['pag']).diagram.items!.has('plat')).toBe(false);
  });

  it('o Detalhe mostra os do grupo numa moldura e os vizinhos de fora como contexto', () => {
    const view = systemView(SHOP(), ['pag']);
    expect(view.crumbs).toEqual(['Geral', 'Grupo pag']);
    expect(view.diagram.groups.map((g) => g.label)).toEqual(['Grupo pag']);
    const members = view.diagram.nodes.filter((n) => n.group !== null);
    expect(members.map((n) => n.id)).toEqual(range('g', 5));
    expect(view.diagram.context!.size).toBe(view.diagram.nodes.length - 5);
    expect(view.diagram.nodes.length).toBeLessThanOrEqual(VIEW_LIMIT);
    // Seta entre dois vizinhos não é assunto deste grupo.
    expect(view.diagram.edges.every((e) => [e.from, e.to].some((id) => !view.diagram.context!.has(id)))).toBe(true);
  });

  it('junta vizinhos pelo grupo quando passam do limite e diz onde eles estão', () => {
    const view = systemView(SHOP(), ['pag']);
    const plat = view.diagram.nodes.find((n) => n.id === 'plat');
    expect(plat).toBeDefined();
    expect(view.diagram.detail!.get('plat')).toBe('14 vizinhos');
    expect(view.targets.get('plat')).toEqual(['plat']);
  });

  it('o que não cabe nem junto vira "mais N", com os nomes à vista', () => {
    const diagram = read(group('meio', many('m', 10)), many('s', 8), ...range('s', 8).map((id) => edge(id, 'm1')));
    const view = systemView(diagram, ['meio']);
    expect(view.diagram.nodes).toHaveLength(VIEW_LIMIT);
    expect(labels(view)).toContain('mais 7');
    expect(view.notes.join(' ')).toContain('Serviço s8');
    expect(view.footnote).toContain('Serviço s8');
    expect(view.footnote).toContain('mais 7');
    expect(systemView(diagram, []).footnote).toBe('');
    expect(view.diagram.edges.reduce((sum, e) => sum + (e.label === 'chama' ? 1 : Number(e.label.split(' ')[0])), 0)).toBe(8);
  });

  it.each([
    ['40 nós sem grupo', () => read(many('a', 40), edge('a1', 'a40'), edge('a2', 'a20'))],
    ['um grupo com 40 nós', () => read(group('g', many('a', 40)), node('fora'), edge('fora', 'a1'), edge('a2', 'a39'))],
    ['13 grupos de um nó', () => read(...range('g', 13).map((id) => group(id, node(`n${id}`))))],
    ['200 nós sem grupo, cada um ligado ao seguinte', () => read(many('a', 200), ...range('a', 199).map((id, i) => edge(id, `a${i + 2}`)))],
    ['grupos que se chamam em ciclo', () => read(group('a', many('a', 12)), group('b', many('b', 12)), edge('a1', 'b1'), edge('b2', 'a2'))],
    ['um nó ligado a todos', () => read(node('hub'), group('g', many('a', 30)), ...range('a', 30).map((id) => edge('hub', id)))],
    ['o exemplo com dois níveis', SHOP],
  ])('%s: até 12 caixas por vista e nenhum nó perdido', async (_, make) => {
    const views = complete(make());
    for (const view of views.slice(0, 4)) expect(findOverlaps(await layoutDiagram(view.diagram))).toEqual([]);
  });

  it('sem grupos bastantes, divide na ordem do arquivo e diz na tela', () => {
    const view = systemView(read(many('a', 40)), []);
    expect(labels(view)).toEqual(['Itens 1–9', 'Itens 10–18', 'Itens 19–27', 'Itens 28–36', 'Itens 37–40']);
    expect(view.notes.join(' ')).toContain('na ordem do arquivo');
    expect(systemView(read(many('a', 40)), [...view.targets.values()][1]!).crumbs).toEqual(['Geral', 'Itens 10–18']);
  });

  it('renomear no .mmd muda todas as vistas em que o nó aparece', () => {
    const source = ['flowchart LR', node('pay', 'Cobrança'), group('a', many('a', 7)), group('b', many('b', 7)), edge('a1', 'pay'), edge('b1', 'pay')].join('\n');
    const before = walk(parseDiagram(source).diagram);
    const after = walk(parseDiagram(source.replace('"Cobrança"', '"Faturamento"')).diagram);
    const where = (views: SystemView[], name: string) => views.filter((v) => labels(v).includes(name)).map((v) => v.name);
    expect(where(before, 'Cobrança')).toEqual(['Geral', 'Grupo a', 'Grupo b']);
    expect(where(after, 'Faturamento')).toEqual(where(before, 'Cobrança'));
    expect(where(after, 'Cobrança')).toEqual([]);
  });

  it('grupo que sumiu do arquivo leva de volta ao nível que sobrou', () => {
    const diagram = SHOP();
    expect(systemView(diagram, ['vendas', 'catalogo']).crumbs).toEqual(['Geral', 'Grupo vendas', 'Grupo catalogo']);
    expect(systemView(diagram, ['vendas', 'sumiu']).path).toEqual(['vendas']);
    expect(systemView(diagram, ['sumiu']).name).toBe('Geral');
  });

  it('não mexe no diagrama nem inventa id que o arquivo possa ter', () => {
    const diagram = read(node('mais'), node('vista'), node('raiz'), many('a', 11), ...range('a', 11).map((id) => edge(id, 'mais')));
    const copy = structuredClone(diagram);
    complete(diagram);
    expect(diagram).toEqual(copy);
  });

  it('aceita ids que são nomes de Object e ids que só mudam na maiúscula', () => {
    const grouped = (id: string, inner: string) => group(id, node(inner));
    complete(read(node('constructor'), node('a'), node('A'), grouped('hasOwnProperty', 'valueOf'), grouped('g', 'x'), grouped('G', 'X'), many('z', 13), edge('constructor', 'valueOf')));
  });

  it('200 sistemas sorteados: nada some, nenhuma vista passa do limite, nenhuma seta fica solta', () => {
    for (let seed = 1; seed <= 200; seed++) {
      let state = seed * 7919;
      const random = (n: number) => {
        state = (state * 1103515245 + 12345) & 0x7fffffff;
        return Math.floor((state / 0x80000000) * n);
      };
      const ids = range('n', 13 + random(90));
      const groups = Array.from({ length: random(20) }, () => [] as string[]);
      const loose: string[] = [];
      for (const id of ids) (groups[random(groups.length + 2)] ?? loose).push(id);
      const blocks = groups.map((own, i) => [i, own] as const).filter(([, own]) => own.length);
      const lines: string[] = loose.map((id) => node(id));
      while (blocks.length) {
        const [i, own] = blocks.pop()!;
        const inner = blocks.length && random(3) === 0 ? blocks.pop()! : null;
        lines.push(group(`g${i}`, ...own.map((id) => node(id)), ...(inner ? [group(`g${inner[0]}`, ...inner[1].map((id) => node(id)))] : [])));
      }
      for (let i = random(ids.length * 3); i > 0; i--) {
        const [from, to] = [ids[random(ids.length)]!, ids[random(ids.length)]!];
        if (from !== to) lines.push(edge(from, to));
      }
      for (const view of complete(read(...lines))) {
        const boxes = new Set(view.diagram.nodes.map((n) => n.id));
        expect(view.diagram.edges.filter((e) => !boxes.has(e.from) || !boxes.has(e.to)), `semente ${seed}, ${view.name}`).toEqual([]);
      }
    }
  });
});
