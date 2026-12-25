import type { ProjectsDeps } from '../ports';

/** Recusa antes de começar se o disco não comporta a cópia. */
export async function ensureSpace(deps: Pick<ProjectsDeps, 'backup'>, needed: number, dir: string): Promise<void> {
  const free = await deps.backup.freeSpace(dir);
  if (free < needed) throw new Error(`Falta espaço no disco: a cópia precisa de ${gigabytes(needed)} e há ${gigabytes(free)} livres.`);
}

function gigabytes(bytes: number): string {
  return `${(bytes / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} GB`;
}
