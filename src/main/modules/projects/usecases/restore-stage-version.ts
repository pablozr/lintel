import type { StageId, StageVersion } from '../../../../shared/contracts';
import { stagePaths } from '../../../../shared/stage-paths';
import { commitMessage } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { stageHistory } from './list-stage-history';
import { loadProject } from './open-project';
import { refreshStageStatuses } from './refresh-stage-statuses';

/** Volta os arquivos da etapa para uma versão antiga num commit novo; o histórico não é reescrito, e edição pendente vira versão. */
export async function restoreStageVersion(
  deps: ProjectsDeps,
  id: string,
  stage: StageId,
  hash: string,
): Promise<StageVersion[]> {
  const project = await loadProject(deps, id);
  const { dir } = project;
  const paths = stagePaths(stage);
  const versions = await deps.store.history(dir, paths);
  if (!versions.some((v) => v.hash === hash)) throw new Error(`A versão ${hash} não é desta etapa.`);
  // O restaurar grava o que estiver pendente: o texto pela metade do agente viraria versão, e parar não o desfaria mais.
  if (deps.agentActive(id)) throw new Error('O agente está trabalhando neste projeto. Espere ele terminar para voltar a uma versão.');
  await deps.store.restore(dir, paths, hash, commitMessage.restore(paths[0] ?? stage, hash), commitMessage.pendingEdits);
  await refreshStageStatuses(deps, project);
  return stageHistory(deps, dir, stage);
}
