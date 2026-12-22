import { GitRepo } from '../../../platform/git';
import type { ArtifactCommits } from '../ports';

export class GitArtifactCommits implements ArtifactCommits {
  async commit(dir: string, paths: readonly string[], message: string): Promise<void> {
    const git = new GitRepo(dir);
    await git.stage(paths);
    await git.commitStaged(message);
  }
}
