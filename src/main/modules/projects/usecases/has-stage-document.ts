import type { StageId } from '../../../../shared/contracts';
import { stagePaths } from '../../../../shared/stage-paths';
import type { ProjectsDeps } from '../ports';
import { loadProject } from './open-project';

export async function hasStageDocument(deps: ProjectsDeps, id: string, stage: StageId): Promise<boolean> {
  const { dir } = await loadProject(deps, id);
  return deps.store.hasDocument(dir, stagePaths(stage));
}
