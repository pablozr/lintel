import { join } from 'node:path';
import type { CreateProjectInput, ProjectSummary } from '../../../../shared/contracts';
import { folderNameFor, normalizeName, type ProjectMeta } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { toSummary } from './to-summary';

/** Cria a pasta do projeto com git e a estrutura inicial, e põe o projeto no índice. */
export async function createProject(deps: ProjectsDeps, input: CreateProjectInput): Promise<ProjectSummary> {
  const name = normalizeName(input.name);
  const root = input.root?.trim() || deps.roots.defaultRoot();
  const dir = await freeDir(deps, root, folderNameFor(name));
  const meta: ProjectMeta = { id: deps.ids.newId(), name, createdAt: deps.clock.now(), archived: false };

  await deps.store.create(dir, meta);
  deps.roots.remember(root);
  return toSummary(deps.index.upsert({ ...meta, dir }));
}

/** `portal`, `portal-2`, `portal-3`… até achar uma pasta que não existe. */
async function freeDir(deps: ProjectsDeps, root: string, base: string): Promise<string> {
  for (let n = 1; ; n++) {
    const dir = join(root, n === 1 ? base : `${base}-${n}`);
    if (!(await deps.store.exists(dir))) return dir;
  }
}
