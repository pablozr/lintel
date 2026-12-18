import type { StageId, StageVersion } from '../../../../shared/contracts';
import { withApprovals } from '../domain/approval';
import { stageFolder } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { loadProject } from './open-project';

/** As versões da etapa: os commits que mexeram na pasta dela, com as aprovações. */
export async function listStageHistory(deps: ProjectsDeps, id: string, stage: StageId): Promise<StageVersion[]> {
  const { dir } = await loadProject(deps, id);
  return stageHistory(deps, dir, stage);
}

export async function stageHistory(deps: Pick<ProjectsDeps, 'store'>, dir: string, stage: StageId): Promise<StageVersion[]> {
  const [versions, tags] = await Promise.all([deps.store.history(dir, stageFolder(stage)), deps.store.approvals(dir)]);
  return withApprovals(versions, tags, stage);
}
