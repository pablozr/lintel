import { CommitMemo, GitRepo, whileLocked, type IgnoredNotice } from '../../../platform/git';
import type { ArtifactCommits } from '../ports';

export class GitArtifactCommits implements ArtifactCommits {
  /** Só a versão aprovada de cada projeto é lida: poucas bastam. */
  private readonly texts = new CommitMemo<string | null>(8);

  constructor(private readonly notice: Pick<IgnoredNotice, 'check'>) {}

  async commit(dir: string, paths: readonly string[], message: string): Promise<void> {
    const git = new GitRepo(dir);
    // Ler não precisa do `index.lock`: sem nada a registrar, um git preso não atrapalha quem chamou.
    if (await git.hasChanges(paths)) await commitPaths(git, paths, message);
    await this.notice.check(git, paths);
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

async function commitPaths(git: GitRepo, paths: readonly string[], message: string): Promise<void> {
  const [head, before] = await Promise.all([git.head(), git.staged(paths)]);
  try {
    await git.stage(paths);
    await git.commitStaged(message, paths);
  } catch (error) {
    await whileLocked(() => undoStage(git, paths, head, before)).catch((next: unknown) => console.error('O stage do documento não voltou:', next));
    throw error;
  }
}

/** O que sobrasse preparado entraria no próximo commit de outra ação. O que a pessoa já tinha preparado ali continua. */
async function undoStage(git: GitRepo, paths: readonly string[], head: string | null, before: Map<string, string[]>): Promise<void> {
  const now = await git.head();
  const entered = now !== head && (!head || (await git.commitsSince(head, paths)) > 0);
  // Com estes arquivos já num commit novo, o stage antigo desfaria o que entrou.
  await (entered ? git.unstage(paths) : git.restoreStaged(paths, before));
}
