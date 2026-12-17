import type { ProjectSummary } from '../../../../shared/contracts';
import { ProjectNotFound, type Project } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { toSummary } from './to-summary';

/** Relê o `projeto.yaml` (pode ter sido editado fora do app) e atualiza o índice. */
export async function openProject(deps: ProjectsDeps, id: string): Promise<ProjectSummary> {
  return toSummary(deps.index.upsert(await loadProject(deps, id)));
}

/** O projeto como está na pasta. Falha se ele não está no índice ou se a pasta sumiu. */
export async function loadProject(deps: ProjectsDeps, id: string): Promise<Project> {
  const indexed = deps.index.get(id);
  if (!indexed) throw new ProjectNotFound(`Projeto não encontrado: ${id}`);
  const meta = await deps.store.read(indexed.dir);
  if (!meta) throw new ProjectNotFound(`A pasta do projeto não foi encontrada: ${indexed.dir}`);
  return { ...meta, dir: indexed.dir };
}
