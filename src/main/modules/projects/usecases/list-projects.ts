import type { ProjectSummary } from '../../../../shared/contracts';
import type { ProjectsDeps } from '../ports';
import { toSummary } from './to-summary';

/** Projetos do índice, arquivados inclusive. A tela decide o que mostrar. */
export function listProjects(deps: Pick<ProjectsDeps, 'index'>): ProjectSummary[] {
  return deps.index.list().map(toSummary);
}
