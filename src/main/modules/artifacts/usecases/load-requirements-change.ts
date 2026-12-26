import type { RequirementsChangeView, StageApproval, StageVersion } from '../../../../shared/contracts';
import { readRequirements, REQUIREMENTS_FILES } from '../domain/requirements';
import { prepareChange } from '../domain/requirements-change';
import type { ArtifactsDeps } from '../ports';

/** O que mudou nos requisitos desde a última versão aprovada (ADR-0037). */
export async function loadRequirementsChange(deps: Pick<ArtifactsDeps, 'files' | 'stages' | 'commits'>, projectId: string): Promise<RequirementsChangeView> {
  const { dir, versions } = await deps.stages.stage(projectId, 'requisitos');
  const approved = lastApproved(versions);
  const view: RequirementsChangeView = { approved: approved?.approval ?? null, items: [], others: [], problem: null };
  if (!approved) return view;

  const [before, after] = await Promise.all([
    deps.commits.read(dir, approved.hash, REQUIREMENTS_FILES.source),
    deps.files.read(dir, REQUIREMENTS_FILES.source),
  ]);
  const old = before === null ? null : readRequirements(before).requirements;
  if (!old) return { ...view, problem: 'A versão aprovada não tem um requisitos.yaml que dê para comparar.' };
  const current = after === null ? null : readRequirements(after);
  if (!current?.requirements) return { ...view, problem: current?.error ?? 'O requisitos.yaml não existe mais.' };
  const change = prepareChange(old, current.requirements);
  const meetings = await deps.files.meetingSegments(dir, change.names);
  return { ...view, ...change.withQuotes(meetings) };
}

/** A versão com a aprovação mais nova: é a que a etapa seguinte usa. */
export function lastApproved(versions: readonly StageVersion[]): (StageVersion & { approval: StageApproval }) | undefined {
  return versions
    .filter((v): v is StageVersion & { approval: StageApproval } => !!v.approval)
    .sort((a, b) => b.approval.version - a.approval.version)[0];
}
