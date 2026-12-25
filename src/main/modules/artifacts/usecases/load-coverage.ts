import type { CoverageView } from '../../../../shared/contracts';
import { checkCoverage, COVERAGE_FILES, coverageLists, readCoverage, readDecisions, type Gap, type GapDecision } from '../domain/coverage';
import { readRequirements, REQUIREMENTS_FILES, type MeetingSegments, type Requirements } from '../domain/requirements';
import type { ArtifactsDeps } from '../ports';

/** Os arquivos por trás da lista, já lidos. */
export interface CoverageInspection {
  requirements: Requirements | null;
  meetings: MeetingSegments;
  /** Null enquanto ninguém procurou, ou com o arquivo quebrado. */
  gaps: Gap[] | null;
  /** Null com o arquivo quebrado: gravar por cima perderia o que a pessoa decidiu. */
  decisions: GapDecision[] | null;
  /** Problemas do `cobertura.yaml`: são da skill `cobertura`. */
  problems: string[];
  /** Problemas do arquivo de decisões: só a pessoa conserta. */
  decisionProblems: string[];
}

/** As falas com um pedido que nenhum requisito atende, e o que a pessoa já decidiu sobre elas (ADR-0036). */
export async function loadCoverage(deps: Pick<ArtifactsDeps, 'files'>, dir: string): Promise<CoverageView> {
  const { requirements, meetings, gaps, decisions, problems, decisionProblems } = await inspectCoverage(deps, dir);
  const ready = !!requirements && meetings.size > 0;
  return {
    ready,
    searched: gaps !== null,
    ...(ready ? coverageLists(gaps ?? [], decisions ?? [], requirements, meetings) : { gaps: [], dismissed: [] }),
    problems: [...problems, ...decisionProblems],
  };
}

export async function inspectCoverage({ files }: Pick<ArtifactsDeps, 'files'>, dir: string): Promise<CoverageInspection> {
  const [yaml, coverage, decided, meetings] = await Promise.all([
    files.read(dir, REQUIREMENTS_FILES.source),
    files.read(dir, COVERAGE_FILES.source),
    files.read(dir, COVERAGE_FILES.decisions),
    files.meetingSegments(dir),
  ]);
  const found = coverage === null ? { gaps: null, errors: [] } : readCoverage(coverage);
  const decisions = decided === null ? { decisions: [], errors: [] } : readDecisions(decided);
  return {
    requirements: yaml === null ? null : readRequirements(yaml).requirements,
    meetings,
    gaps: found.gaps,
    decisions: decisions.decisions,
    problems: [...found.errors, ...checkCoverage(found.gaps ?? [], meetings)],
    decisionProblems: decisions.errors,
  };
}
