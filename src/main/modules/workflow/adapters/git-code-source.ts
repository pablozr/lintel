import { execFile } from 'node:child_process';
import { lstat, open, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { promisify } from 'node:util';
import { filterCode, type FilteredCode, type ReadTracked, type TrackedFile } from '../domain/code-filter';
import type { CodeSource } from '../ports';

const run = promisify(execFile);

const GONE = 'A pasta do repositório ligado não existe mais. Desligue e ligue de novo.';
const UNREADABLE =
  'O git não conseguiu listar os arquivos deste repositório: ele está incompleto ou pede para baixar o que falta, o que o Lintel não faz.';

/**
 * O repositório ligado, só para leitura (ADR-0049). Não usa o `GitRepo` de propósito: o git não pode
 * rodar com a pasta dele como diretório de trabalho (no Windows, um `git.exe` plantado nela seria o
 * executado), nem chamar o `core.fsmonitor` da configuração dele, nem regravar o índice.
 */
export class GitCodeSource implements CodeSource {
  async root(dir: string): Promise<string> {
    const real = await realpath(dir).catch(() => {
      throw new Error(GONE);
    });
    const out = await git(real, 'rev-parse', '--is-inside-work-tree', '--show-cdup').catch(() => null);
    if (!out?.startsWith('true')) throw new Error('A pasta escolhida não é um repositório git.');
    if (out.split('\n')[1]?.trim()) throw new Error('Escolha a raiz do repositório git, não uma pasta dentro dele.');
    return real;
  }

  async read(repo: string): Promise<FilteredCode> {
    const root = await this.root(repo);
    // Também cobre a queda do próprio git (o 2.55 dá falha de segmentação com certos índices).
    const listing = await git(root, 'ls-files', '-z', '-s').catch(() => {
      throw new Error(UNREADABLE);
    });
    const tracked: TrackedFile[] = listing.split('\0').flatMap((line) => {
      const tab = line.indexOf('\t');
      return tab < 0 ? [] : [{ mode: line.slice(0, line.indexOf(' ')), path: line.slice(tab + 1) }];
    });
    return filterCode(tracked, readInside(root));
  }

  async overlaps(repo: string, dirs: readonly string[]): Promise<boolean> {
    // `relative` ignora maiúsculas no Windows; o realpath resolve link e junção antes.
    const inside = (parent: string, child: string) => {
      const path = relative(parent, child);
      return path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
    };
    const real = await realpath(repo);
    for (const dir of dirs) {
      const other = await realpath(dir).catch(() => dir);
      if (inside(real, other) || inside(other, real)) return true;
    }
    return false;
  }
}

/**
 * Lê um arquivo da pasta de trabalho sem atravessar link simbólico nem junção. Abre primeiro e lê pelo
 * descritor; só depois confere que o caminho ainda é real e ainda aponta para o mesmo arquivo aberto.
 */
function readInside(root: string): ReadTracked {
  const same = (a: string, b: string) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
  return async (path, maxBytes) => {
    const file = join(root, ...path.split('/'));
    try {
      const info = await lstat(file);
      if (info.isSymbolicLink()) return 'link';
      if (!info.isFile()) return 'ausente';
      const handle = await open(file, 'r');
      try {
        const opened = await handle.stat({ bigint: true });
        if (opened.size > BigInt(maxBytes)) return 'grande';
        const content = await handle.readFile();
        if (!same(await realpath(file), file)) return 'link';
        const now = await lstat(file, { bigint: true });
        if (now.dev !== opened.dev || now.ino !== opened.ino) return 'link';
        return content.length > maxBytes ? 'grande' : content;
      } finally {
        await handle.close();
      }
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? '';
      if (['ENOENT', 'ENOTDIR'].includes(code)) return 'ausente';
      // Um arquivo travado fica de fora sozinho, na lista, e não derruba a leitura.
      if (['EBUSY', 'EPERM', 'EACCES'].includes(code)) return 'preso';
      throw error;
    }
  };
}

/**
 * Todo git sobre o repositório ligado passa por aqui. A configuração dele é hostil até prova em contrário:
 * nenhum transporte é permitido (`GIT_ALLOW_PROTOCOL` com um nome que não existe vale mais que o
 * `protocol.*.allow` do repositório, também em git antigo), objeto ausente não é buscado e nem hook nem
 * fsmonitor rodam.
 */
async function git(repo: string, ...args: string[]): Promise<string> {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_OPTIONAL_LOCKS: '0',
    GIT_ALLOW_PROTOCOL: 'nenhum',
    GIT_NO_LAZY_FETCH: '1',
    GIT_TERMINAL_PROMPT: '0',
  };
  for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) delete env[name];
  const safe = ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null'];
  const { stdout, stderr } = await run('git', [...safe, '-C', repo, ...args], {
    env,
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  // Com um objeto faltando, o git pode terminar com sucesso e uma lista pela metade.
  if (/^(error|fatal):/m.test(stderr)) throw new Error(stderr);
  return stdout;
}
