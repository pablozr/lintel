// node scripts/bench-diagram.mjs [--cache-first] (Node 24)
// Só a primeira série de 12 nós inclui a carga do ELK. Sem DOM ou pintura.
import { deepStrictEqual } from 'node:assert';
import { availableParallelism } from 'node:os';
import { createLayoutCache, foldGroups, layoutBothWays } from '../src/renderer/app/diagram/diagram-layout.ts';

function chain(size) {
  return {
    direction: 'LR',
    groups: [{ id: 'g1', label: 'Group 1' }, { id: 'g2', label: 'Group 2' }],
    nodes: Array.from({ length: size }, (_, i) => ({
      id: `n${i}`, label: `Service ${i}`, kind: 'service', chokepoint: false, group: i < size / 2 ? 'g1' : 'g2',
    })),
    edges: Array.from({ length: size - 1 }, (_, i) => ({ from: `n${i}`, to: `n${i + 1}`, label: 'HTTPS' })),
  };
}

console.log('CPUs disponíveis:', availableParallelism());
for (const size of [12, 60]) {
  const diagram = chain(size);
  const states = [[], ['g1'], [], ['g1'], [], ['g1'], []];
  const cached = createLayoutCache();
  const direct = (diagram, closed) => layoutBothWays(foldGroups(diagram, closed));
  const runs = process.argv.includes('--cache-first') ? [cached, direct] : [direct, cached];
  const expected = [];
  for (const run of runs) {
    const times = [];
    for (const [index, ids] of states.entries()) {
      const closed = new Set(ids);
      const start = performance.now();
      const result = await run(diagram, closed);
      times.push((performance.now() - start).toFixed(3));
      if (run === runs[0]) expected.push(result);
      else deepStrictEqual(result, expected[index]);
    }
    console.log(size, run === cached ? 'com cache' : 'sem cache', '(ms)', times.join(' '));
  }
}
