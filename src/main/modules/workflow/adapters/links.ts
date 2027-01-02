import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';

/** O caminho, contado de `root`, passa por um link ou uma junção, ou é um? `root` em si não conta. */
export async function crossesLink(root: string, path: string): Promise<boolean> {
  let at = root;
  for (const part of path.split('/').filter(Boolean)) {
    at = join(at, part);
    const info = await lstat(at).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
      throw error;
    });
    if (!info) return false;
    if (info.isSymbolicLink()) return true;
  }
  return false;
}

/**
 * Os arquivos comuns desse caminho (pasta ou arquivo), contados de `root`, sem entrar em link, junção,
 * outro repositório git ou pasta que `skip` recuse. O `git ls-files` entraria nas junções do Windows.
 */
export async function filesWithoutLinks(root: string, path: string, skip: (folder: string) => boolean): Promise<string[]> {
  const files: string[] = [];
  const visit = async (at: string): Promise<void> => {
    // `lstat`, e não o tipo do `readdir`: este chama de link também o arquivo só na nuvem (OneDrive).
    const info = await lstat(join(root, at)).catch(() => null);
    if (info?.isFile()) files.push(at);
    if (!info?.isDirectory() || skip(at)) return;
    const names = await readdir(join(root, at));
    if (names.some((name) => name.toLowerCase() === '.git')) return;
    for (const name of names) await visit(`${at}/${name}`);
  };
  const start = path.replace(/\/$/, '');
  if (!(await crossesLink(root, start))) await visit(start);
  return files;
}
