import { z } from 'zod';
import { noPositions, type DiagramPositions } from '../../../../shared/diagram-positions';

/** Na raiz do projeto, onde nenhum agente tem escopo de escrita (ADR-0020 e 0042). */
export const POSITIONS_FILE = 'diagrama/posicoes.json';

const coordinate = z.number().min(-20_000).max(20_000);
/** O mesmo formato de id do diagrama. */
const nodes = z.record(z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/).max(100), z.strictObject({ x: coordinate, y: coordinate }));
const positions = z.strictObject({ LR: nodes, TB: nodes });
const file = positions.extend({ versao: z.literal(1) });

export function toPositions(value: unknown): DiagramPositions {
  const parsed = positions.safeParse(value);
  if (!parsed.success) throw new TypeError('Posições do diagrama inválidas.');
  return parsed.data;
}

/** Sem arquivo ou com ele estragado, o desenho é o automático; `problem` diz por que. */
export function readPositions(source: string | null): { positions: DiagramPositions; problem: string | null } {
  if (source === null) return { positions: noPositions(), problem: null };
  try {
    const { LR, TB } = file.parse(JSON.parse(source));
    return { positions: { LR, TB }, problem: null };
  } catch {
    return { positions: noPositions(), problem: `${POSITIONS_FILE} tem erro. Corrija ou apague o arquivo para mover as caixas.` };
  }
}

/** Ids em ordem: mover uma caixa muda só as linhas dela no git. */
export function writePositions({ LR, TB }: DiagramPositions): string {
  const sorted = (map: DiagramPositions['LR']) => Object.fromEntries(Object.entries(map).sort(([a], [b]) => (a < b ? -1 : 1)));
  return `${JSON.stringify({ versao: 1, LR: sorted(LR), TB: sorted(TB) }, null, 2)}\n`;
}
