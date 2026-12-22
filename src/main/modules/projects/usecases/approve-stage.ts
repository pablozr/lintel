import type { ProjectSummary, StageId } from '../../../../shared/contracts';
import { stagePaths } from '../../../../shared/stage-paths';
import { approvalMessage, approvalTagName, latestApprovals, nextApprovalVersion, normalizeApprover } from '../domain/approval';
import type { ProjectsDeps } from '../ports';
import { loadProject } from './open-project';
import { refreshStageStatuses } from './refresh-stage-statuses';
import { toSummary } from './to-summary';

/**
 * "Marcar como aprovado" (ADR-0011): a tag `<etapa>-aprovado-vN` no último commit da etapa, com
 * quem aprovou na mensagem. A data é a da tag.
 */
export async function approveStage(deps: ProjectsDeps, id: string, stage: StageId, by: string): Promise<ProjectSummary> {
  const approver = normalizeApprover(by);
  const project = await loadProject(deps, id);
  const paths = stagePaths(stage);
  // O primeiro commit, o da criação, só traz o .gitkeep: a etapa precisa de uma versão depois dele.
  if ((await deps.store.history(project.dir, paths)).length < 2)
    throw new Error('A etapa ainda não tem documento para aprovar.');
  const tags = await deps.store.approvals(project.dir);
  const latest = latestApprovals(tags).get(stage);
  if (latest && !(await deps.store.changedSince(project.dir, latest.commit, paths)))
    throw new Error(`Esta versão já está aprovada (v${latest.version}). Para aprovar de novo, atualize a etapa antes.`);
  await deps.store.approve(project.dir, paths, approvalTagName(stage, nextApprovalVersion(tags, stage)), approvalMessage(approver));
  return toSummary(await refreshStageStatuses(deps, project));
}
