import type { StageId } from '../../../../shared/contracts';
import type { ArtifactsDeps } from '../ports';
import { loadArchitecture } from './load-architecture';
import { refreshRequirements, type RequirementsRefresh } from './refresh-requirements';

/** Depois de uma execução do agente: gera os arquivos derivados da etapa e roda a checagem dela. */
export async function refreshStage(deps: Pick<ArtifactsDeps, 'files'>, stage: StageId, dir: string): Promise<RequirementsRefresh> {
  if (stage === 'requisitos') return refreshRequirements(deps, dir);
  const problems = stage === 'arquitetura' ? (await loadArchitecture(deps, dir)).problems : [];
  return { written: [], problems, reviewFindings: null };
}
