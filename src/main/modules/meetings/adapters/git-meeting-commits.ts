import { GitRepo } from '../../../platform/git';
import type { MeetingCommits } from '../ports';

export class GitMeetingCommits implements MeetingCommits {
  async commit(projectDir: string, paths: readonly string[], message: string): Promise<void> {
    const git = new GitRepo(projectDir);
    await git.stage(paths);
    await git.commitStaged(message);
  }
}
