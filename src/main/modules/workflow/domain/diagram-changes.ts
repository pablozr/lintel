import type { DiagramChange, DiagramChanges, EdgeChange, NodeChange } from '../../../../shared/contracts';
import type { Diagram, DiagramNode } from '../../../../shared/diagram';

const ORDER: readonly DiagramChange[] = ['entra', 'sai', 'muda', 'fica'];

/**
 * O que a proposta muda no estado atual (ADR-0049), sem IA: caixas pelo id e setas pelas duas
 * pontas. Trocar o id de uma caixa conta como sair uma e entrar outra.
 */
export function diagramChanges(current: Diagram, proposed: Diagram): DiagramChanges {
  return { nodes: nodeChanges(current, proposed), edges: edgeChanges(current, proposed) };
}

function nodeChanges(current: Diagram, proposed: Diagram): NodeChange[] {
  const before = new Map(current.nodes.map((n) => [n.id, n]));
  const after = new Map(proposed.nodes.map((n) => [n.id, n]));
  const group = (diagram: Diagram, node: DiagramNode) => diagram.groups.find((g) => g.id === node.group)?.label ?? 'nenhum';
  const changes = [...new Set([...before.keys(), ...after.keys()])].map((id): NodeChange => {
    const old = before.get(id);
    const next = after.get(id);
    if (!old) return { id, label: next!.label, change: 'entra', details: [] };
    if (!next) return { id, label: old.label, change: 'sai', details: [] };
    const details: string[] = [];
    if (old.label !== next.label) details.push(`nome: "${old.label}" → "${next.label}"`);
    if (old.kind !== next.kind) details.push(`tipo: ${old.kind} → ${next.kind}`);
    if (old.group !== next.group) details.push(`grupo: ${group(current, old)} → ${group(proposed, next)}`);
    if (old.chokepoint !== next.chokepoint) details.push(next.chokepoint ? 'passou a ser gargalo' : 'deixou de ser gargalo');
    return { id, label: next.label, change: details.length ? 'muda' : 'fica', details };
  });
  return sorted(changes, (n) => n.id);
}

function edgeChanges(current: Diagram, proposed: Diagram): EdgeChange[] {
  const before = byEnds(current);
  const after = byEnds(proposed);
  const changes = [...new Set([...before.keys(), ...after.keys()])].map((key): EdgeChange => {
    const old = before.get(key);
    const next = after.get(key);
    const { from, to, label } = (next ?? old)!;
    const change: DiagramChange = !old ? 'entra' : !next ? 'sai' : old.label !== next.label ? 'muda' : 'fica';
    return { from, to, label, change, details: change === 'muda' ? [`rótulo: "${old!.label}" → "${next!.label}"`] : [] };
  });
  return sorted(changes, (e) => `${e.from} ${e.to}`);
}

/** Duas setas entre as mesmas caixas viram uma, com os rótulos em ordem. */
function byEnds(diagram: Diagram) {
  const labels = new Map<string, { from: string; to: string; labels: string[] }>();
  for (const { from, to, label } of diagram.edges) {
    const key = `${from} ${to}`;
    const found = labels.get(key) ?? { from, to, labels: [] };
    found.labels.push(label);
    labels.set(key, found);
  }
  return new Map([...labels].map(([key, e]) => [key, { from: e.from, to: e.to, label: [...e.labels].sort().join('; ') }]));
}

const sorted = <T extends { change: DiagramChange }>(items: T[], key: (item: T) => string): T[] =>
  items.sort((a, b) => ORDER.indexOf(a.change) - ORDER.indexOf(b.change) || key(a).localeCompare(key(b)));
