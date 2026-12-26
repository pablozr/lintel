import { basename, dirname, join } from 'node:path';
import type { ProjectSummary } from '../../../../shared/contracts';
import { BACKUP_CONTENT, BACKUP_MANIFEST, backupDifferences, InvalidBackup, parseManifest, totalBytes } from '../domain/backup';
import type { ProjectsDeps } from '../ports';
import { ensureSpace } from './ensure-space';
import { freeDir } from './free-dir';
import { refreshStageStatuses } from './refresh-stage-statuses';
import { toSummary } from './to-summary';

/**
 * Traz uma cópia para a pasta-raiz padrão, confere cada arquivo com a ficha e põe o projeto na
 * lista. A cópia fica como está, e um projeto que ainda existe aqui não é tocado (ADR-0031).
 */
export async function restoreBackup(deps: ProjectsDeps, chosen: string): Promise<ProjectSummary> {
  // Quem entra na cópia e escolhe a pasta `projeto` também acerta.
  const candidates = basename(chosen) === BACKUP_CONTENT ? [chosen, dirname(chosen)] : [chosen];
  let source = chosen;
  let text: string | null = null;
  for (const candidate of candidates) {
    source = candidate;
    text = await deps.backup.readText(join(candidate, BACKUP_MANIFEST));
    if (text !== null) break;
  }
  if (text === null) throw new InvalidBackup(`Esta pasta não é uma cópia completa do Lintel: falta o arquivo ${BACKUP_MANIFEST}.`);
  const manifest = parseManifest(text);

  const current = deps.index.get(manifest.project.id);
  if (current && (await deps.store.read(current.dir))?.id === manifest.project.id)
    throw new Error(`"${current.name}" já está neste computador, em ${current.dir}. Para usar a cópia no lugar, mova ou renomeie essa pasta antes.`);

  const root = deps.roots.defaultRoot();
  await deps.backup.ensureDir(root);
  await ensureSpace(deps, totalBytes(manifest.files), root);
  const dir = await freeDir(deps.backup, root, manifest.folder);
  try {
    const wrong = backupDifferences(manifest, await deps.backup.copyTree(join(source, BACKUP_CONTENT), dir));
    if (wrong.length) throw new InvalidBackup(`A cópia mudou desde que foi feita e não foi restaurada. Não bate: ${listed(wrong)}.`);
    const meta = await deps.store.read(dir);
    if (meta?.id !== manifest.project.id) throw new InvalidBackup('O projeto dentro da cópia não é o que a ficha dela descreve.');
    deps.roots.remember(root);
    return toSummary(await refreshStageStatuses(deps, { ...meta, dir }));
  } catch (error) {
    await deps.backup.discard(dir);
    throw error;
  }
}

function listed(paths: string[]): string {
  return paths.length > 3 ? `${paths.slice(0, 3).join(', ')} e mais ${paths.length - 3}` : paths.join(', ');
}
