import { describe, expect, it } from 'vitest';
import { parseDiagram } from '../../../shared/diagram';
import { createLayoutCache, findOverlaps, foldGroups, layoutBothWays, layoutDiagram, pickLayout, wrap } from './diagram-layout';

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
