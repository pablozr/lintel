import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { simpleGit } from 'simple-git';
import { GitRepo } from '../../../platform/git';
import type { CodeWorkspace } from '../ports';

/**
 * A pasta em que o agente trabalha ao ler um repositório: `<raiz>/<execução>/`, com git próprio e
 * sem a identidade da pessoa. Vive só durante a execução.
 */
export class TempCodeWorkspace implements CodeWorkspace {
  constructor(private readonly root: string) {}

  async create(runId: string, files: readonly { path: string; content: string }[]): Promise<string> {
    const dir = join(this.root, runId);
    await this.remove(runId);
    await mkdir(dir, { recursive: true });
    await new GitRepo(dir).init({ anonymous: true });
    // Caminho fundo de um repositório mais o da pasta temporária passa dos 260 do Windows.
    await simpleGit({ baseDir: dir }).addConfig('core.longpaths', 'true');
    for (const file of files) {
      const target = join(dir, ...file.path.split('/'));
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, file.content);
    }
    return dir;
  }

  remove(runId: string): Promise<void> {
    return remove(join(this.root, runId));
  }

  removeAll(): Promise<void> {
    return remove(this.root);
  }
}

// O processo do provedor pode segurar a pasta por um instante depois de terminar.
const remove = (dir: string) => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
