import type { StageId } from './projects.contract';

export const artifactsChannels = {
  exportPdf: 'artifacts:export-pdf',
} as const;

export interface ArtifactsApi {
  /**
   * Exporta um documento da etapa (caminho relativo à pasta dela) como PDF formal, no arquivo que
   * o usuário escolher. Devolve onde gravou, ou null se ele cancelou.
   */
  exportPdf(projectId: string, stage: StageId, path: string): Promise<string | null>;
}
