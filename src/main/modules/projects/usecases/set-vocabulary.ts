import { commitMessage, normalizeVocabulary } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { loadProject } from './open-project';

/** Troca o vocabulário do projeto (ADR-0035). Vale para as próximas transcrições. */
export async function setVocabulary(deps: ProjectsDeps, id: string, terms: readonly string[]): Promise<void> {
  const next = normalizeVocabulary(terms);
  if (deps.agentActive(id)) throw new Error('O agente está trabalhando neste projeto. Espere ele terminar para mudar isto.');
  const { dir, vocabulary: before, ...meta } = await loadProject(deps, id);
  if (JSON.stringify(before ?? []) === JSON.stringify(next)) return;
  await deps.store.saveMeta(dir, { ...meta, ...(next.length ? { vocabulary: next } : {}) }, commitMessage.vocabulary(next.length));
}
