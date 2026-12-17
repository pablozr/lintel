import { basename, dirname, join } from 'node:path';
import type { CreateProjectInput, ProjectSummary } from '../../../../shared/contracts';
import { folderNameFor, normalizeName, type ProjectMeta } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { toSummary } from './to-summary';

/**
 * Cria a pasta do projeto com git e a estrutura inicial, e põe o projeto no índice.
 * Com `dir`, a pasta escolhida é o projeto; se ela já for um projeto do Lintel, só entra no índice.
 */
export async function createProject(deps: ProjectsDeps, input: CreateProjectInput): Promise<ProjectSummary> {
  const chosen = input.dir?.trim();
  if (chosen) {
    const existing = await deps.store.read(chosen);
    // A pasta-mãe vira pasta-raiz conhecida: é o que deixa o índice se refazer a partir das pastas.
    deps.roots.remember(dirname(chosen));
    if (existing) return toSummary(deps.index.upsert({ ...existing, dir: chosen }));
  }
  const name = normalizeName(input.name?.trim() || (chosen ? basename(chosen) : ''));
  const root = input.root?.trim() || deps.roots.defaultRoot();
  const dir = chosen ?? (await freeDir(deps, root, folderNameFor(name)));
  const meta: ProjectMeta = { id: deps.ids.newId(), name, createdAt: deps.clock.now(), archived: false };

  await deps.store.create(dir, meta);
  if (!chosen) deps.roots.remember(root);
  return toSummary(deps.index.upsert({ ...meta, dir }));
}

/** `portal`, `portal-2`, `portal-3`… até achar uma pasta que não existe. */
async function freeDir(deps: ProjectsDeps, root: string, base: string): Promise<string> {
  for (let n = 1; ; n++) {
    const dir = join(root, n === 1 ? base : `${base}-${n}`);
    if (!(await deps.store.exists(dir))) return dir;
  }
}
