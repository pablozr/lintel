import { CommitMemo, GitRepo, type IgnoredNotice } from '../../../platform/git';
import type { ArtifactCommits } from '../ports';

export class GitArtifactCommits implements ArtifactCommits {
  /** Só a versão aprovada de cada projeto é lida: poucas bastam. */
  private readonly texts = new CommitMemo<string | null>(8);

  constructor(private readonly notice?: IgnoredNotice) {}

  async commit(dir: string, paths: readonly string[], message: string): Promise<void> {
    const git = new GitRepo(dir);
    // Ler não precisa do `index.lock`: sem nada a registrar, um git preso não atrapalha quem chamou.
    if (!(await git.hasChanges(paths))) return this.notice?.check(git, paths);
    const before = await git.staged(paths);
    await git.stage(paths).catch(async (error: unknown) => {
      // Com erro, o `add` pode ter preparado uma parte. O que a pessoa já tinha preparado ali continua.
      await git.restoreStaged(paths, before).catch(() => undefined);
      throw error;
    });
    try {
      await git.commitStaged(message, paths);
    } catch (error) {
      // O que sobrasse preparado entraria no próximo commit de outra ação, como o de uma reunião.
      await git.unstage(paths).catch(() => undefined);
      throw error;
    }
  }

  tracked(dir: string, folder: string): Promise<string[]> {
    return new GitRepo(dir).listFiles([folder]);
  }

  ignored(dir: string, paths: readonly string[]): Promise<string[]> {
    return new GitRepo(dir).ignored(paths);
  }

  read(dir: string, hash: string, path: string): Promise<string | null> {
    return this.texts.get([hash], [dir, path], () => new GitRepo(dir).fileAt(hash, path));
  }
}
