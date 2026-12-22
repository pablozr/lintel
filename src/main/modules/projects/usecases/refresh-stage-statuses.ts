import { STAGES } from '../../../../shared/contracts';
import { stagePaths } from '../../../../shared/stage-paths';
import { earlierPaths, latestApprovals, stageStatus } from '../domain/approval';
import type { Project, StageStatuses } from '../domain/project';
import type { IndexedProject, ProjectsDeps } from '../ports';

/**
 * Recalcula do git o estado das etapas: aprovada pela tag mais nova, desatualizada quando uma
 * etapa anterior mudou depois da versão aprovada (ADR-0005), e grava no índice.
 */
export async function refreshStageStatuses(deps: Pick<ProjectsDeps, 'store' | 'index'>, project: Project): Promise<IndexedProject> {
  const indexed = deps.index.get(project.id) ?? deps.index.upsert(project);
  const latest = latestApprovals(await deps.store.approvals(project.dir));
  const stages = { ...indexed.stages } as StageStatuses;
  for (const stage of STAGES) {
    const tag = latest.get(stage.id);
    const drift = tag && {
      ownChanged: await deps.store.changedSince(project.dir, tag.commit, stagePaths(stage.id)),
      earlierChanged: await deps.store.changedSince(project.dir, tag.commit, earlierPaths(stage.id)),
    };
    stages[stage.id] = stageStatus(indexed.stages[stage.id], drift ?? null);
  }
  return deps.index.setStages(project.id, stages);
}
