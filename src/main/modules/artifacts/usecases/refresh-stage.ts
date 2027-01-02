import type { StageId } from '../../../../shared/contracts';
import { STRESS_SKILL } from '../../../../shared/stress';
import { FRAMING_NAMES } from '../domain/decision-framing';
import type { ArtifactsDeps } from '../ports';
import { loadArchitecture } from './load-architecture';
import { inspectCoverage } from './load-coverage';
import { loadStress } from './load-stress';
import { refreshRequirements } from './refresh-requirements';
import { refreshRoadmap, type StageRefresh } from './refresh-roadmap';

/** Depois de uma execução do agente: gera os arquivos derivados da etapa e roda a checagem dela. `changed` são os arquivos que ela mudou. */
export async function refreshStage(
  deps: Pick<ArtifactsDeps, 'files'>,
  stage: StageId,
  dir: string,
  skill: string,
  changed: readonly string[] = [],
): Promise<StageRefresh> {
  if (stage === 'roadmap') return refreshRoadmap(deps, dir, skill);
  if (stage === 'requisitos' && skill === 'cobertura') {
    const { gaps, problems } = await inspectCoverage(deps, dir);
    if (!gaps && !problems.length) problems.push('Falta o requisitos/cobertura.yaml.');
    return { written: [], problems, reviewFindings: null, next: null };
  }
  if (stage === 'requisitos' && skill === STRESS_SKILL)
    return { written: [], problems: (await loadStress(deps, dir)).problems, reviewFindings: null, next: null };
  if (stage === 'requisitos') return { ...(await refreshRequirements(deps, dir)), next: null };
  if (stage !== 'arquitetura') return { written: [], problems: [], reviewFindings: null, next: null };
  const { architecture, problems } = await loadArchitecture(deps, dir);
  // Só aqui: lida ou aprovada sem passar pelo agente, a arquitetura antiga continua como está (ADR-0052).
  if (changed.some((path) => path.startsWith('arquitetura/')) && architecture?.decisions.every((d) => !d.framing))
    problems.push(`decisoes.yaml: toda decisão precisa de ${FRAMING_NAMES}.`);
  return { written: [], problems, reviewFindings: null, next: null };
}
