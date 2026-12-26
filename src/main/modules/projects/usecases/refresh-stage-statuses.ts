import { STAGES } from '../../../../shared/contracts';
import { stagePaths } from '../../../../shared/stage-paths';
import { earlierPaths, latestApprovals, stageStatus } from '../domain/approval';
import { initialStageStatuses, type Project } from '../domain/project';
import type { IndexedProject, ProjectsDeps } from '../ports';

/**
 * Recalcula do git o estado das etapas: aprovada pela tag mais nova, desatualizada quando uma
 * etapa anterior mudou depois da versão aprovada (ADR-0005), e grava no índice.
 */
export async function refreshStageStatuses(deps: Pick<ProjectsDeps, 'store' | 'index'>, project: Project): Promise<IndexedProject> {
  const previous = deps.index.get(project.id)?.stages ?? initialStageStatuses();
  const latest = latestApprovals(await deps.store.approvals(project.dir));
  const stages = { ...previous };
  for (const stage of STAGES) {
    const tag = latest.get(stage.id);
    const drift = tag && {
      ownChanged: await deps.store.changedSince(project.dir, tag.commit, stagePaths(stage.id)),
      earlierChanged: await deps.store.changedSince(project.dir, tag.commit, earlierPaths(stage.id)),
    };
    stages[stage.id] = stageStatus(previous[stage.id], drift ?? null);
  }
  // Só registra a pasta depois de conseguir abrir o Git e conferir todas as aprovações.
  return deps.index.upsert(project, stages);
}
