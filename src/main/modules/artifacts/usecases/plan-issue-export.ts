import { parse, stringify } from 'yaml';
import type { IssueExportPlan, IssueExportStart } from '../../../../shared/contracts';
import { ADR_FILES, readAdrs, requirementItems } from '../domain/adrs';
import { GITHUB_FILE, issueDrafts, issueViews, markPrefix, parseRepository, planIssues, type IssuePlan } from '../domain/issue-export';
import { readRequirements, REQUIREMENTS_FILES } from '../domain/requirements';
import { checkRoadmap, readRoadmap, ROADMAP_FILES } from '../domain/roadmap';
import type { ArtifactsDeps, IssueRepository } from '../ports';
import { lastApproved } from './load-requirements-change';

/** O que a tela mostra antes de falar com o GitHub: a versão aprovada e o repositório da última vez. */
export async function startIssueExport(deps: Pick<ArtifactsDeps, 'files' | 'stages'>, projectId: string): Promise<IssueExportStart> {
  const { dir, versions } = await deps.stages.stage(projectId, 'roadmap');
  return { approved: lastApproved(versions)?.approval ?? null, repository: readRepository(await deps.files.read(dir, GITHUB_FILE)) };
}

/** Compara a versão aprovada com as issues do repositório. Só lê. */
export async function planIssueExport(deps: ArtifactsDeps, projectId: string, repository: string): Promise<IssueExportPlan> {
  const { plan, target, version } = await inspectIssues(deps, projectId, repository);
  return { repository: target, version, ...issueViews(plan) };
}

export async function inspectIssues(
  deps: ArtifactsDeps,
  projectId: string,
  repository: string,
): Promise<{ dir: string; plan: IssuePlan; target: IssueRepository; version: number }> {
  const name = parseRepository(repository);
  if (!name) throw new Error('Escreva o repositório como dono/nome.');
  const { dir, versions } = await deps.stages.stage(projectId, 'roadmap');
  const approved = lastApproved(versions);
  if (!approved) throw new Error('Aprove o roadmap antes de exportar.');

  const [roadmapYaml, requirementsYaml, adrsYaml] = await Promise.all(
    [ROADMAP_FILES.source, REQUIREMENTS_FILES.source, ADR_FILES.source].map((path) => deps.commits.read(dir, approved.hash, path)),
  );
  const { roadmap, errors } = readRoadmap(roadmapYaml ?? '');
  const problems = roadmap ? checkRoadmap(roadmap, null, null) : errors;
  if (!roadmap || problems.length) throw new Error(`A versão aprovada do roadmap tem um problema: ${problems[0] ?? 'falta o roadmap.yaml.'}`);
  const items = requirementItems(requirementsYaml ? readRequirements(requirementsYaml).requirements : null);
  const adrs = adrsYaml ? readAdrs(adrsYaml).set : null;
  const drafts = issueDrafts(roadmap, items, new Map(adrs?.adrs.map((a) => [a.number, a.title])));

  const target = await deps.issues.repository(name);
  const tracked = await deps.issues.list(target.name, markPrefix(projectId));
  return { dir, plan: planIssues(projectId, drafts, tracked), target, version: approved.approval.version };
}

export function repositoryFile(name: string): string {
  return stringify({ repositorio: name });
}

function readRepository(yaml: string | null): string | null {
  try {
    const value: unknown = yaml === null ? null : (parse(yaml) as { repositorio?: unknown } | null)?.repositorio;
    return typeof value === 'string' ? parseRepository(value) : null;
  } catch {
    return null;
  }
}
