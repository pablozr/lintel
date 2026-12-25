import { commitMessage, normalizeHiddenNames } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { loadProject } from './open-project';

/** Liga (com a lista de nomes, que pode ser vazia) ou desliga (null) a ocultação de dados pessoais (ADR-0033). */
export async function setRedaction(deps: ProjectsDeps, id: string, names: readonly string[] | null): Promise<void> {
  const next = names && normalizeHiddenNames(names);
  if (deps.agentActive(id)) throw new Error('O agente está trabalhando neste projeto. Espere ele terminar para mudar isto.');
  const { dir, hiddenNames: before, ...meta } = await loadProject(deps, id);
  if (JSON.stringify(before ?? null) === JSON.stringify(next)) return;
  await deps.store.saveMeta(dir, { ...meta, ...(next ? { hiddenNames: next } : {}) }, commitMessage.redaction(next));
}
