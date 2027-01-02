import type { GitRepo } from './git';

/** O que a pessoa escreve ou lê. O áudio fica fora do git de propósito (ADR-0018), e disso não há o que avisar. */
const TEXT = /\.(md|ya?ml|json|mmd)$/i;

/**
 * Diz que o que foi salvo não entra no histórico porque o projeto manda o git ignorar. É aviso, e não
 * erro: quem ignora a pasta de propósito continua trabalhando. Uma vez por pasta,
 * até nada mais nela estar ignorado.
 */
export class IgnoredNotice {
  private readonly told = new Set<string>();

  constructor(private readonly show: (text: string) => void) {}

  /** Para depois de salvar e de tentar o commit. Nunca falha: o arquivo já está salvo. */
  async check(git: GitRepo, paths: readonly string[]): Promise<void> {
    try {
      const key = (path: string) => `${git.dir}\0${path.split('/')[0]}`;
      const leftOut = async (among: readonly string[]) => (await git.leftOut(among)).filter((path) => TEXT.test(path));
      const files = await leftOut(paths);
      const still = new Set(files.map(key));
      for (const folder of new Set(paths.map((path) => path.split('/')[0]!)))
        if (this.told.has(key(folder)) && !still.has(key(folder)) && !(await leftOut([folder])).length) this.told.delete(key(folder));
      for (const folder of new Set(files.map(key))) {
        if (this.told.has(folder)) continue;
        this.told.add(folder);
        const [first, ...others] = files.filter((path) => key(path) === folder);
        const more = others.length ? ` e mais ${others.length}` : '';
        this.show(`Este projeto manda o git ignorar “${first}”${more}. Está salvo no disco, mas não entra no histórico.`);
      }
    } catch (error) {
      console.error('Não deu para avisar sobre o que o git ignora:', error);
    }
  }
}
