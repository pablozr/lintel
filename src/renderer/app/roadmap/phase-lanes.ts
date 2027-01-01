export interface PhaseLanes {
  /** A faixa de cada fase, na ordem da lista. */
  lanes: number[];
  count: number;
  /** As dependências, pela linha de cada ponta. */
  links: { from: number; to: number }[];
}

const LANE = 24;
const LANES_W = 96;

/** De uma faixa à outra: muitas se apertam, para sobrar lugar para o nome da fase. */
export function laneGap(count: number): number {
  return Math.min(LANE, LANES_W / Math.max(1, count - 1));
}

/**
 * Em que faixa fica cada fase, como no gráfico de um git log: a fase segura a faixa dela até a última
 * que a espera, e por isso nenhuma ligação passa por cima de outra fase.
 */
export function phaseLanes(phases: readonly { number: number; dependsOn: readonly number[] }[]): PhaseLanes {
  const rows = new Map(phases.map((p, row) => [p.number, row]));
  const links = phases.flatMap((p, to) =>
    [...new Set(p.dependsOn)].flatMap((number) => {
      const from = rows.get(number);
      return from !== undefined && from < to ? [{ from, to }] : [];
    }),
  );
  const last = phases.map((_, row) => Math.max(row, ...links.filter((l) => l.from === row).map((l) => l.to)));
  const lanes: number[] = [];
  phases.forEach((_, row) => {
    const taken = new Set(lanes.filter((_, before) => last[before]! > row));
    let lane = 0;
    while (taken.has(lane)) lane++;
    lanes.push(lane);
  });
  return { lanes, count: Math.max(0, ...lanes) + 1, links };
}
