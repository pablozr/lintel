import type { StageId, StageVersion } from '../../../../shared/contracts';
import { commitMessage, stageFolder } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { stageHistory } from './list-stage-history';
import { loadProject } from './open-project';
import { refreshStageStatuses } from './refresh-stage-statuses';

/** Volta a pasta da etapa para uma versão antiga num commit novo; o histórico não é reescrito. */
export async function restoreStageVersion(
  deps: ProjectsDeps,
  id: string,
  stage: StageId,
  hash: string,
): Promise<StageVersion[]> {
  const project = await loadProject(deps, id);
  const { dir } = project;
  const folder = stageFolder(stage);
  const versions = await deps.store.history(dir, folder);
  if (!versions.some((v) => v.hash === hash)) throw new Error(`A versão ${hash} não é desta etapa.`);
  await deps.store.restore(dir, folder, hash, commitMessage.restore(folder, hash));
  await refreshStageStatuses(deps, project);
  return stageHistory(deps, dir, stage);
}
