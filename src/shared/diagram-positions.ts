/**
 * As caixas que a pessoa moveu no diagrama (ADR-0042). Ficam fora do Mermaid e fora da pasta da
 * etapa. Uma lista por direção do desenho: o mesmo nó tem outro lugar deitado e em pé.
 */
export type NodePositions = Record<string, { x: number; y: number }>;

export interface DiagramPositions {
  LR: NodePositions;
  TB: NodePositions;
}

export const noPositions = (): DiagramPositions => ({ LR: {}, TB: {} });
