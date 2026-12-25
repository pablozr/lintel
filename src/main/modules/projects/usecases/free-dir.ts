import { join } from 'node:path';

/** `portal`, `portal-2`, `portal-3`… até achar uma pasta que não existe. */
export async function freeDir(disk: { exists(dir: string): Promise<boolean> }, root: string, base: string, separator = '-'): Promise<string> {
  for (let n = 1; ; n++) {
    const dir = join(root, n === 1 ? base : `${base}${separator}${n}`);
    if (!(await disk.exists(dir))) return dir;
  }
}
