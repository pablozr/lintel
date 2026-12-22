import type { StageDocument, StageId } from '../../../../shared/contracts';
import { stagePaths } from '../../../../shared/stage-paths';
import type { ProjectsDeps } from '../ports';
import { loadProject } from './open-project';

/** Os documentos da etapa, para o painel do artefato. */
export async function listStageDocuments(deps: ProjectsDeps, id: string, stage: StageId): Promise<StageDocument[]> {
  const { dir } = await loadProject(deps, id);
  return deps.store.documents(dir, stagePaths(stage));
}
