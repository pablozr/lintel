import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { GitRepo } from './git';

/**
 * Diz que o que foi salvo não entra no histórico porque o projeto manda o git ignorar. É aviso, e não
 * erro: quem ignora a pasta de propósito continua trabalhando. Uma vez por pasta enquanto o app está aberto.
 */
export class IgnoredNotice {
  private readonly told = new Set<string>();

  constructor(private readonly show: (text: string) => void) {}

  /** Para quando o git não viu mudança nos caminhos. Nunca falha: o arquivo já está salvo. */
  async check(git: GitRepo, paths: readonly string[]): Promise<void> {
    try {
      const fresh = paths.filter((path) => !this.told.has(this.key(git, path)) && existsSync(resolve(git.dir, path)));
      for (const path of await git.ignored(fresh)) {
        // Versionado, o git veria a mudança mesmo com a regra: aqui, não mudou nada.
        if ((await git.listFiles([path])).length || this.told.has(this.key(git, path))) continue;
        this.told.add(this.key(git, path));
        this.show(`A mudança foi salva no disco, mas este projeto manda o git ignorar “${path}”: ela não entra no histórico.`);
      }
    } catch (error) {
      console.error('Não deu para avisar sobre o que o git ignora:', error);
    }
  }

  private key(git: GitRepo, path: string): string {
    return `${git.dir}\0${path.split('/')[0]}`;
  }
}
