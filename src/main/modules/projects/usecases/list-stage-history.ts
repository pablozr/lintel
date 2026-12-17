import type { StageId, StageVersion } from '../../../../shared/contracts';
import { stageFolder } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { loadProject } from './open-project';

/** As versões da etapa: os commits que mexeram na pasta dela. */
export async function listStageHistory(deps: ProjectsDeps, id: string, stage: StageId): Promise<StageVersion[]> {
  const { dir } = await loadProject(deps, id);
  return deps.store.history(dir, stageFolder(stage));
}
