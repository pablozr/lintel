import { STAGES, type ProjectSummary, type StageId } from '../../../../shared/contracts';
import type { IndexedProject } from '../ports';

export function toSummary(project: IndexedProject & { behind?: ReadonlySet<StageId> }): ProjectSummary {
  return {
    id: project.id,
    name: project.name,
    dir: project.dir,
    createdAt: project.createdAt,
    archived: project.archived,
    stages: STAGES.map((stage) => ({ id: stage.id, label: stage.label, status: project.stages[stage.id], ...(project.behind?.has(stage.id) && { behind: true }) })),
  };
}
