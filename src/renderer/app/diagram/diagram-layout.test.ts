import { describe, expect, it } from 'vitest';
import { parseDiagram } from '../../../shared/diagram';
import { createLayoutCache, findOverlaps, foldGroups, layoutBothWays, layoutDiagram, NODE_TEXT_X, NODE_W, overlap, pickLayout, textWidth, titleBox, wrap, wrapWidth } from './diagram-layout';

const MMD = (direction: string) => `flowchart ${direction}
  loja["Loja virtual"]:::client
  painel["Painel do gerente de operações"]:::client
  subgraph nuvem["Servidor da empresa"]
    api["API de vendas"]:::service
    fila["Fila de e-mails"]:::queue
    envio["Envio de e-mails"]:::service
    banco["PostgreSQL"]:::db
  end
  subgraph fora["Parceiros"]
    correio["Serviço de e-mail"]:::external
    erp["ERP"]:::external
  end
  loja -->|"HTTPS"| api
  painel -->|"HTTPS"| api
  api -->|"grava pedidos"| banco
  api -->|"enfileira"| fila
  fila -->|"entrega o próximo"| envio
  envio -->|"marca como enviado"| banco
  envio -->|"SMTP"| correio
  api -->|"exporta notas"| erp
  erp -->|"avisa mudança de preço"| api
  class banco,api chokepoint`;

describe('layoutDiagram', () => {
  it.each(['LR', 'TB'])('%s: nada se sobrepõe, e cada nó fica dentro do grupo dele', async (direction) => {
    const layout = await layoutDiagram(parseDiagram(MMD(direction)).diagram);
    expect(findOverlaps(layout)).toEqual([]);
    const groups = new Map(layout.groups.map((g) => [g.id, g]));
    for (const n of layout.nodes) {
      const box = n.node.group ? groups.get(n.node.group)! : { x: 0, y: 0, width: layout.width, height: layout.height };
      expect(n.x).toBeGreaterThanOrEqual(box.x);
      expect(n.y).toBeGreaterThanOrEqual(box.y);
      expect(n.x + n.width).toBeLessThanOrEqual(box.x + box.width);
      expect(n.y + n.height).toBeLessThanOrEqual(box.y + box.height);
    }
    expect(layout.edges.every((e) => /^M[\d.]+ [\d.]+L/.test(e.path))).toBe(true);
  });

  it.each(['LR', 'TB'])('%s: nenhum rótulo cai sobre o título de um grupo', async (direction) => {
    const layout = await layoutDiagram(parseDiagram(MMD(direction)).diagram);
    for (const g of layout.groups) for (const e of layout.edges) expect(overlap(titleBox(g), e.label), `${g.id} ${e.label.lines}`).toBe(false);
  });

  it.each([1, 3, 4])('cartão de um grupo com %i itens', async (total) => {
    const nodes = Array.from({ length: total }, (_, i) => `    n${i}["Item ${i}"]:::db`).join('\n');
    const { diagram } = parseDiagram(`flowchart LR\n  subgraph g["Grupo"]\n${nodes}\n  end\n  s["Solto"]:::client\n  class n${total - 1} chokepoint`);
    const box = (await layoutDiagram(foldGroups(diagram, new Set(['g'])))).nodes.find((n) => n.node.id === 'g')!;
    expect(box.card!.items.map((i) => i.label)).toEqual(['Item 0', 'Item 1', 'Item 2'].slice(0, total));
    expect([box.card!.more, box.card!.alert]).toEqual(total === 4 ? [1, true] : [0, false]);
    expect(box.card!.items.map((i) => i.chokepoint).includes(true)).toBe(total < 4);
    expect(box.height).toBe(64 + Math.min(3, total) * 22 + (total > 3 ? 20 : 0));
  });

  it('nome longo quebra dentro da caixa, mesmo sem espaço, e é cortado na linha do cartão', async () => {
    const long = 'ServicoDeConciliacaoBancariaInternacional';
    const { diagram } = parseDiagram(`flowchart LR\n  subgraph g["${long}"]\n    a["${long}"]:::service\n  end\n  b["${long} de cartões"]:::service\n  class b chokepoint`);
    const { nodes } = await layoutDiagram(foldGroups(diagram, new Set(['g'])));
    const b = nodes.find((n) => n.node.id === 'b')!;
    expect(b.lines.join('').replaceAll(' ', '')).toBe(`${long}decartões`);
    for (const line of b.lines) expect(NODE_TEXT_X + textWidth(line, 13, true)).toBeLessThanOrEqual(NODE_W - 28);
    expect(b.height).toBeGreaterThanOrEqual(b.lines.length * 16 + 16);
    expect(nodes.find((n) => n.node.id === 'g')!.card!.items[0]!.label).toMatch(/^Servico.+…$/);
  });

  it.each(['LR', 'TB'])('%s: título longo quebra e cabe no grupo, sem tocar nas caixas dele', async (direction) => {
    const { diagram } = parseDiagram(`flowchart ${direction}\n  subgraph g["Faturamento, cobrança e conciliação bancária"]\n    a["A"]:::service\n  end\n  b["B"]:::client\n  b -->|"chama"| a`);
    const { groups: [g], nodes } = await layoutDiagram(diagram);
    const title = titleBox(g!);
    expect(title.x + title.width).toBeLessThanOrEqual(g!.x + g!.width);
    expect(title.height).toBeGreaterThan(19);
    expect(overlap(title, nodes.find((n) => n.node.id === 'a')!)).toBe(false);
  });

  it('três setas iguais do mesmo nó saem de um ponto só; rótulos diferentes continuam separados', async () => {
    const starts = async (labels: string[]) => {
      const { diagram } = parseDiagram(`flowchart LR\n  o["Origem"]:::service\n${labels.map((l, i) => `  n${i}["N${i}"]:::db\n  o -->|"${l}"| n${i}`).join('\n')}`);
      const { edges } = await layoutDiagram({ ...diagram, context: new Set() });
      return new Set(edges.map((e) => e.path.split('L')[0])).size;
    };
    expect(await starts(['chama', 'chama', 'chama', 'chama'])).toBe(1);
    expect(await starts(['lê', 'grava', 'apaga'])).toBe(3);
  });

  it.each(['LR', 'TB'])('%s: nenhuma seta sai do canto arredondado de um cartão', async (direction) => {
    const { diagram } = parseDiagram(MMD(direction));
    const { nodes, edges } = await layoutDiagram({ ...foldGroups(diagram, new Set(['nuvem', 'fora'])), context: new Set() });
    for (const e of edges) {
      const [x, y] = e.path.slice(1).split('L')[0]!.split(' ').map(Number) as [number, number];
      const from = nodes.find((n) => n.node.id === e.from)!;
      const corner = direction === 'LR' ? Math.min(y - from.y, from.y + from.height - y) : Math.min(x - from.x, from.x + from.width - x);
      expect(corner, `${e.from} → ${e.to}`).toBeGreaterThanOrEqual(12);
    }
  });

  it('acusa sobreposição quando existe', async () => {
    const layout = await layoutDiagram(parseDiagram(MMD('LR')).diagram);
    layout.nodes[1]!.x = layout.nodes[0]!.x;
    layout.nodes[1]!.y = layout.nodes[0]!.y;
    expect(findOverlaps(layout)).toContain('nó loja sobre nó painel');
  });

  it('recolhe grupos: junta as setas repetidas, guarda o chokepoint e não perde ligação', async () => {
    const { diagram } = parseDiagram(MMD('LR'));
    const folded = foldGroups(diagram, new Set(['nuvem']));
    expect(folded.groups.map((g) => g.id)).toEqual(['fora']);
    expect(folded.nodes.find((n) => n.id === 'nuvem')).toMatchObject({ label: 'Servidor da empresa', chokepoint: true });
    expect(folded.edges).toContainEqual({ from: 'nuvem', to: 'correio', label: 'SMTP' });
    const twice = foldGroups(diagram, new Set(['nuvem', 'fora'])).edges;
    expect(twice).toContainEqual({ from: 'nuvem', to: 'fora', label: '2 ligações' });
    expect(twice).toContainEqual({ from: 'fora', to: 'nuvem', label: 'avisa mudança de preço' });
    const layout = await layoutDiagram(folded);
    expect(layout.nodes.find((n) => n.node.id === 'nuvem')?.inside).toBe(4);
    expect(findOverlaps(layout)).toEqual([]);
  });

  it('deita ou levanta o desenho conforme o espaço', async () => {
    const both = await layoutBothWays(parseDiagram(MMD('LR')).diagram);
    expect(pickLayout(both, { width: 5000, height: 5000 })).toBe(both[0]);
    expect(pickLayout(both, { width: 570, height: 5000 })).toBe(both[1]);
  });

  it('quebra o texto sem cortar palavra', () => {
    expect(wrap('Painel do gerente de operações', 20)).toEqual(['Painel do gerente de', 'operações']);
    expect(wrap('Superextraordinariamente', 10)).toEqual(['Superextraordinariamente']);
  });

  it('acento decomposto não se solta da letra ao partir a palavra', () => {
    const lines = wrapWidth('Descontinuação'.normalize('NFD'), 120, 13, true);
    expect(lines.filter((line) => /^\p{M}/u.test(line))).toEqual([]);
  });

  it('pela largura, parte a palavra que sozinha não cabe', () => {
    expect(wrapWidth('Loja virtual', 200, 13)).toEqual(['Loja virtual']);
    expect(wrapWidth('Superextraordinariamente', 80, 13).length).toBeGreaterThan(1);
    expect(wrapWidth('', 80, 13)).toEqual(['']);
  });
});

describe('createLayoutCache', () => {
  const { diagram } = parseDiagram(MMD('LR'));
  const open = new Set<string>();
  const both = new Set(['nuvem', 'fora']);

  it('compartilha o cálculo em curso ao alternar rapidamente e preserva as duas orientações', async () => {
    const get = createLayoutCache();
    const first = get(diagram, both);
    const second = get(diagram, open);
    expect(get(diagram, new Set(['fora', 'nuvem']))).toBe(first);
    await Promise.all([first, second]);
    expect(get(diagram, open)).toBe(second);
    expect(await first).toStrictEqual(await layoutBothWays(foldGroups(diagram, both)));
  });

  it('descarta falhas para tentar de novo e ignora falhas de outro diagrama', async () => {
    const get = createLayoutCache(async (input) => {
      if (input === diagram) throw new Error('ELK');
      return [];
    });
    const old = get(diagram, open);
    const next = { ...diagram };
    const current = get(next, open);
    expect(current).not.toBe(old);
    await expect(old).rejects.toThrow('ELK');
    expect(get(next, open)).toBe(current);
    const retry = get(diagram, open);
    await expect(retry).rejects.toThrow('ELK');
    const again = get(diagram, open);
    expect(again).not.toBe(retry);
    await expect(again).rejects.toThrow('ELK');
  });

  it('mantém as quatro combinações usadas mais recentemente', () => {
    const get = createLayoutCache(async () => []);
    const first = get(diagram, open);
    const second = get(diagram, both);
    get(diagram, new Set(['fora']));
    get(diagram, new Set(['nuvem']));
    expect(get(diagram, open)).toBe(first);
    get(diagram, new Set(['terceiro']));
    expect(get(diagram, open)).toBe(first);
    expect(get(diagram, both)).not.toBe(second);
  });
});
