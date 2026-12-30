import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDiagram } from '../../../../shared/diagram';
import { diagramChanges } from './diagram-changes';

const read = (lines: string[]) => parseDiagram(['flowchart LR', ...lines].join('\n')).diagram;

const before = read([
  'web["Painel"]:::client',
  'api["API"]:::service',
  'fila["Fila"]:::queue',
  'web -->|"HTTPS"| api',
  'api -->|"publica"| fila',
]);
const after = read([
  'web["Painel"]:::client',
  'subgraph nuvem["Nuvem"]',
  'api["API pública"]:::service',
  'end',
  'db["Banco"]:::db',
  'web -->|"HTTPS"| api',
  'api -->|"grava"| db',
  'class web chokepoint',
]);

describe('diagramChanges', () => {
  it('diz o que entra, sai, muda e fica, caixa por caixa, pelo id', () => {
    const { nodes } = diagramChanges(before, after);
    expect(nodes.map((n) => [n.id, n.change])).toEqual([
      ['db', 'entra'],
      ['fila', 'sai'],
      ['api', 'muda'],
      ['web', 'muda'],
    ]);
    expect(nodes.find((n) => n.id === 'api')!.details).toEqual(['nome: "API" → "API pública"', 'grupo: nenhum → Nuvem']);
    expect(nodes.find((n) => n.id === 'web')!.details).toEqual(['passou a ser gargalo']);
  });

  it('compara as setas pelas pontas', () => {
    const { edges } = diagramChanges(before, after);
    expect(edges.map((e) => [e.from, e.to, e.change])).toEqual([
      ['api', 'db', 'entra'],
      ['api', 'fila', 'sai'],
      ['web', 'api', 'fica'],
    ]);
  });

  it('um rótulo novo numa seta é mudança, e a ordem das linhas não é', () => {
    const one = read(['a["A"]:::service', 'b["B"]:::service', 'a -->|"lê"| b', 'a -->|"grava"| b']);
    const reordered = read(['b["B"]:::service', 'a["A"]:::service', 'a -->|"grava"| b', 'a -->|"lê"| b']);
    expect(diagramChanges(one, reordered).edges.map((e) => e.change)).toEqual(['fica']);
    const relabeled = read(['a["A"]:::service', 'b["B"]:::service', 'a -->|"apaga"| b']);
    expect(diagramChanges(one, relabeled).edges).toEqual([
      { from: 'a', to: 'b', label: 'apaga', change: 'muda', details: ['rótulo: "grava; lê" → "apaga"'] },
    ]);
  });
});

it('o exemplo de diagrama da skill estado-atual passa no leitor do app', () => {
  const skill = readFileSync(join(__dirname, '..', 'skills', 'estado-atual', 'SKILL.md'), 'utf8').replaceAll('\r\n', '\n');
  const example = /```\n(flowchart LR\n[\s\S]*?)```/.exec(skill)![1]!;
  expect(parseDiagram(example).errors).toEqual([]);
});
