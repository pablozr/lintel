import { describe, expect, it } from 'vitest';
import { parseDiagram } from '../../../shared/diagram';
import { findOverlaps, layoutDiagram, wrap } from './diagram-layout';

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

  it('quebra o texto sem cortar palavra', () => {
    expect(wrap('Painel do gerente de operações', 20)).toEqual(['Painel do gerente de', 'operações']);
    expect(wrap('Superextraordinariamente', 10)).toEqual(['Superextraordinariamente']);
  });
});
