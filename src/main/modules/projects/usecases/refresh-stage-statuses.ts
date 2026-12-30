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
  // As consultas só leem o git e não dependem uma da outra: em série, abrir o projeto somava um
  // processo do git atrás do outro.
  await Promise.all(
    STAGES.map(async (stage) => {
      const tag = latest.get(stage.id);
      if (!tag) return void (stages[stage.id] = stageStatus(previous[stage.id], null));
      const [ownChanged, earlierChanged] = await Promise.all([
        deps.store.changedSince(project.dir, tag.commit, stagePaths(stage.id)),
        deps.store.changedSince(project.dir, tag.commit, earlierPaths(stage.id)),
      ]);
      stages[stage.id] = stageStatus(previous[stage.id], { ownChanged, earlierChanged });
    }),
  );
  // Só registra a pasta depois de conseguir abrir o Git e conferir todas as aprovações.
  return deps.index.upsert(project, stages);
}
