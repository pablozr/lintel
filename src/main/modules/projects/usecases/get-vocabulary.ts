import type { ProjectsDeps } from '../ports';
import { loadProject } from './open-project';

/** Os termos que a transcrição deste projeto deve preferir (ADR-0035). */
export async function getVocabulary(deps: ProjectsDeps, id: string): Promise<string[]> {
  return (await loadProject(deps, id)).vocabulary ?? [];
}
