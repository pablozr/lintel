import type { ProjectSummary } from '../../../../shared/contracts';
import { commitMessage, normalizeName } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { loadProject } from './open-project';
import { refreshStageStatuses } from './refresh-stage-statuses';
import { toSummary } from './to-summary';

/** Muda o nome no `projeto.yaml`. A pasta continua com o nome antigo. */
export async function renameProject(deps: ProjectsDeps, id: string, newName: string): Promise<ProjectSummary> {
  const name = normalizeName(newName);
  const { dir, ...meta } = await loadProject(deps, id);
  if (meta.name !== name) await deps.store.saveMeta(dir, { ...meta, name }, commitMessage.rename(meta.name, name));
  return toSummary(await refreshStageStatuses(deps, { ...meta, name, dir }));
}
