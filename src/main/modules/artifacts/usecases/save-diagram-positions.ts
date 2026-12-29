import type { DiagramPositions } from '../../../../shared/diagram-positions';
import { POSITIONS_FILE, readPositions, writePositions } from '../domain/positions';
import type { ArtifactsDeps } from '../ports';

/**
 * Grava onde a pessoa pôs as caixas. O commit vem quando ela sai do diagrama, não a cada arraste.
 * Com o agente trabalhando, recusa: o que mudasse agora seria dado como dele e desfeito (ADR-0020).
 */
export async function saveDiagramPositions(
  deps: Pick<ArtifactsDeps, 'files' | 'stages' | 'commits' | 'agentActive'>,
  projectId: string,
  positions: DiagramPositions,
  commit: boolean,
): Promise<void> {
  const { dir } = await deps.stages.stage(projectId, 'arquitetura');
  const current = await deps.files.read(dir, POSITIONS_FILE);
  const { problem } = readPositions(current);
  if (problem) throw new Error(problem);
  const text = writePositions(positions);
  const nothingToKeep = current === null && !Object.keys(positions.LR).length && !Object.keys(positions.TB).length;
  const changed = !nothingToKeep && text !== current;
  // Conferido logo antes de gravar, sem espera no meio.
  if (deps.agentActive(projectId)) {
    if (changed) throw new Error('O agente está trabalhando neste projeto. Espere ele terminar para mover as caixas.');
    return;
  }
  if (changed) await deps.files.write(dir, POSITIONS_FILE, text);
  if (commit && !nothingToKeep) await deps.commits.commit(dir, [POSITIONS_FILE], 'diagrama: guarda o lugar das caixas');
}
