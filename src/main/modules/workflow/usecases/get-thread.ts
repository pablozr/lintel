import type { StageId, ThreadView } from '../../../../shared/contracts';
import { toRunSummary } from '../domain/run';
import type { WorkflowDeps } from '../ports';

export function getThread(deps: WorkflowDeps, projectId: string, stage: StageId): ThreadView {
  const run = deps.chat.activeRun(projectId, stage);
  return {
    projectId,
    stage,
    provider: deps.chat.latestSession(projectId, stage)?.provider ?? null,
    messages: deps.chat.messages(projectId, stage),
    activeRun: run ? toRunSummary(run) : null,
  };
}
