import type { ProjectSummary } from '../../../../shared/contracts';
import { commitMessage } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { loadProject } from './open-project';
import { toSummary } from './to-summary';

/** Marca o projeto como arquivado. A pasta e o histórico ficam como estão. */
export async function archiveProject(deps: ProjectsDeps, id: string): Promise<ProjectSummary> {
  const { dir, ...meta } = await loadProject(deps, id);
  if (!meta.archived) await deps.store.saveMeta(dir, { ...meta, archived: true }, commitMessage.archive(meta.name));
  return toSummary(deps.index.upsert({ ...meta, archived: true, dir }));
}
