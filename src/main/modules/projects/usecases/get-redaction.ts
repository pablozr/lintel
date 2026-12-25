import type { ProjectsDeps } from '../ports';
import { loadProject } from './open-project';

/** Os nomes que o projeto oculta do agente, ou null se ele não oculta dados. */
export async function getRedaction(deps: ProjectsDeps, id: string): Promise<string[] | null> {
  return (await loadProject(deps, id)).hiddenNames ?? null;
}
