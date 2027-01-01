import type { StageId } from '../../../../shared/contracts';
import { STRESS_SKILL } from '../domain/stress';
import type { ArtifactsDeps } from '../ports';
import { loadArchitecture } from './load-architecture';
import { inspectCoverage } from './load-coverage';
import { loadStress } from './load-stress';
import { refreshRequirements } from './refresh-requirements';
import { refreshRoadmap, type StageRefresh } from './refresh-roadmap';

/** Depois de uma execução do agente: gera os arquivos derivados da etapa e roda a checagem dela. */
export async function refreshStage(deps: Pick<ArtifactsDeps, 'files'>, stage: StageId, dir: string, skill: string): Promise<StageRefresh> {
  if (stage === 'roadmap') return refreshRoadmap(deps, dir, skill);
  if (stage === 'requisitos' && skill === 'cobertura') {
    const { gaps, problems } = await inspectCoverage(deps, dir);
    if (!gaps && !problems.length) problems.push('Falta o requisitos/cobertura.yaml.');
    return { written: [], problems, reviewFindings: null, next: null };
  }
  if (stage === 'requisitos' && skill === STRESS_SKILL)
    return { written: [], problems: (await loadStress(deps, dir)).problems, reviewFindings: null, next: null };
  if (stage === 'requisitos') return { ...(await refreshRequirements(deps, dir)), next: null };
  const problems = stage === 'arquitetura' ? (await loadArchitecture(deps, dir)).problems : [];
  return { written: [], problems, reviewFindings: null, next: null };
}
