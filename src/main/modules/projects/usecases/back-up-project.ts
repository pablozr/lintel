import { basename, isAbsolute, join, relative } from 'node:path';
import type { ProjectBackupInfo } from '../../../../shared/contracts';
import { BACKUP_CONTENT, BACKUP_MANIFEST, backupFolderName, manifestText, totalBytes } from '../domain/backup';
import type { ProjectsDeps } from '../ports';
import { ensureSpace } from './ensure-space';
import { freeDir } from './free-dir';
import { loadProject } from './open-project';

/**
 * Copia o projeto inteiro, com áudio e histórico, para uma pasta nova dentro de `destination`.
 * Nunca escreve por cima de uma cópia anterior (ADR-0031).
 */
export async function backUpProject(deps: ProjectsDeps, id: string, destination: string): Promise<ProjectBackupInfo> {
  const { dir, name } = await loadProject(deps, id);
  if (contains(dir, destination)) throw new Error('Escolha uma pasta fora do projeto, de preferência em outro disco.');
  if (!(await deps.backup.exists(destination))) throw new Error(`A pasta ${destination} não foi encontrada. O disco está conectado?`);
  const busy = await deps.busy(id);
  if (busy) throw new Error(busy);
  await ensureSpace(deps, await deps.backup.size(dir), destination);

  const createdAt = deps.clock.now();
  const target = await freeDir(deps.backup, destination, backupFolderName(basename(dir), createdAt), ' ');
  try {
    const copy = await deps.backup.copyTree(dir, join(target, BACKUP_CONTENT));
    const manifest = { project: { id, name }, folder: basename(dir), createdAt, ...copy };
    await deps.backup.writeText(join(target, BACKUP_MANIFEST), manifestText(manifest));
    return { dir: target, files: copy.files.length, bytes: totalBytes(copy.files), skipped: copy.skipped };
  } catch (error) {
    await deps.backup.discard(target);
    throw error;
  }
}

function contains(parent: string, path: string): boolean {
  const rel = relative(parent, path);
  return !rel.startsWith('..') && !isAbsolute(rel);
}
