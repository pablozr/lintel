import { describe, expect, it } from 'vitest';
import { laneGap, phaseLanes } from './phase-lanes';

const phases = (...deps: number[][]) => deps.map((dependsOn, i) => ({ number: i + 1, dependsOn }));

describe('phaseLanes', () => {
  it('põe fases em sequência numa faixa só', () => {
    expect(phaseLanes(phases([], [1], [2]))).toEqual({
      lanes: [0, 0, 0],
      count: 1,
      links: [
        { from: 0, to: 1 },
        { from: 1, to: 2 },
      ],
    });
  });

  it('separa as que podem andar juntas e volta à faixa de origem quando elas se encontram', () => {
    expect(phaseLanes(phases([], [1], [1, 2])).lanes).toEqual([0, 1, 0]);
  });

  it('nenhuma ligação passa por cima de uma fase no meio do caminho', () => {
    const { lanes, links } = phaseLanes(phases([], [1], [1], [2, 3], [], [1, 5], [4, 6]));
    for (const { from, to } of links) {
      for (let row = from + 1; row < to; row++) expect(lanes[row], `${from}→${to} na linha ${row}`).not.toBe(lanes[from]);
    }
  });

  it('reaproveita a faixa: muitas fases que só dependem da primeira não abrem uma cada', () => {
    expect(phaseLanes(phases([], [1], [1], [1], [1])).count).toBe(2);
  });

  it('ignora dependência que não existe, repetida ou que vem depois', () => {
    expect(phaseLanes(phases([2, 9], [1, 1])).links).toEqual([{ from: 0, to: 1 }]);
  });

  it('com muitas faixas, elas se apertam em vez de tomar o lugar do nome', () => {
    const { count } = phaseLanes(phases(...Array.from({ length: 29 }, () => []), Array.from({ length: 29 }, (_, i) => i + 1)));
    expect(count).toBe(29);
    expect((count - 1) * laneGap(count)).toBeLessThanOrEqual(96);
    expect([laneGap(1), laneGap(2), laneGap(5)]).toEqual([24, 24, 24]);
  });
});
