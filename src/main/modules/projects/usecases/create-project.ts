import { basename, dirname, relative } from 'node:path';
import type { CreateProjectInput, ProjectSummary } from '../../../../shared/contracts';
import { folderNameFor, normalizeName, type Project, type ProjectMeta } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { freeDir } from './free-dir';
import { refreshStageStatuses } from './refresh-stage-statuses';
import { toSummary } from './to-summary';

/**
 * Cria a pasta do projeto com git e a estrutura inicial, e põe o projeto no índice.
 * Com `dir`, a pasta escolhida é o projeto; se ela já for um projeto do Lintel, entra no índice com
 * as aprovações que o git dela prova.
 */
export async function createProject(deps: ProjectsDeps, input: CreateProjectInput): Promise<ProjectSummary> {
  const chosen = input.dir?.trim();
  if (chosen) {
    const existing = await deps.store.read(chosen);
    if (existing) await assertCanImport(deps, { ...existing, dir: chosen });
    // A pasta-mãe vira pasta-raiz conhecida: é o que deixa o índice se refazer a partir das pastas.
    deps.roots.remember(dirname(chosen));
    if (existing) return toSummary(await refreshStageStatuses(deps, { ...existing, dir: chosen }));
  }
  const name = normalizeName(input.name?.trim() || (chosen ? basename(chosen) : ''));
  const root = input.root?.trim() || deps.roots.defaultRoot();
  const dir = chosen ?? (await freeDir(deps.store, root, folderNameFor(name)));
  const meta: ProjectMeta = { id: deps.ids.newId(), name, createdAt: deps.clock.now(), archived: false };

  await deps.store.create(dir, meta);
  if (!chosen) deps.roots.remember(root);
  return toSummary(deps.index.upsert({ ...meta, dir }));
}

async function assertCanImport(deps: ProjectsDeps, project: Project): Promise<void> {
  // Sem o histórico, o git atribui à etapa commits que não são dela e não prova as aprovações.
  if (!(await deps.store.hasFullHistory(project.dir)))
    throw new Error(
      'Esta pasta veio sem o histórico das versões. Se foi baixada como ZIP, use "git clone" no lugar; se é um clone raso, rode "git fetch --unshallow --tags" nela e abra de novo.',
    );
  const current = deps.index.get(project.id);
  // `relative` vazio é a mesma pasta, ainda que escrita com outra caixa ou barra no Windows.
  if (current && relative(current.dir, project.dir) !== '' && (await deps.store.read(current.dir))?.id === project.id)
    throw new Error(`"${current.name}" já está neste computador, em ${current.dir}. Para usar esta pasta no lugar, mova ou renomeie aquela antes.`);
}
