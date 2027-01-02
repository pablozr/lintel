import type { DiffFile, StageId } from '../../../../shared/contracts';
import { stagePaths } from '../../../../shared/stage-paths';
import { parseUnifiedDiff, trimContext } from '../domain/diff';
import type { ProjectsDeps } from '../ports';
import { loadProject } from './open-project';

/** O que a versão mudou nos documentos da etapa, comparada com a versão anterior da mesma etapa. */
export async function diffStageVersion(deps: ProjectsDeps, id: string, stage: StageId, hash: string): Promise<DiffFile[]> {
  const { dir } = await loadProject(deps, id);
  const paths = stagePaths(stage);
  const versions = await deps.store.history(dir, paths);
  const index = versions.findIndex((v) => v.hash === hash);
  if (index < 0) throw new Error(`A versão ${hash} não é desta etapa.`);
  const previous = versions[index + 1]?.hash ?? null;
  return trimContext(parseUnifiedDiff(await deps.store.diff(dir, paths, previous, hash), paths[0] ?? ''));
}
