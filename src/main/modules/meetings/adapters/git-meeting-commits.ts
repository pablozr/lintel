import { GitRepo } from '../../../platform/git';
import type { MeetingCommits } from '../ports';

const LIMIT_MS = 30_000;

export class GitMeetingCommits implements MeetingCommits {
  /** O último commit de cada projeto: dois juntos disputariam o `index.lock` do git. */
  private readonly last = new Map<string, Promise<void>>();

  commit(projectDir: string, paths: readonly string[], message: string): Promise<void> {
    const run = () => withinLimit(commitPaths(projectDir, paths, message));
    const last = this.last.get(projectDir);
    const turn = last ? last.then(run) : run();
    this.last.set(projectDir, turn.catch(() => undefined));
    // Quem pediu espera 30 s ao todo, com a fila. O commit que passou disso ainda é tentado na vez dele.
    return last ? withinLimit(turn) : turn;
  }
}

async function commitPaths(projectDir: string, paths: readonly string[], message: string): Promise<void> {
  const git = new GitRepo(projectDir);
  await git.stage(paths);
  // Só os caminhos da reunião: o que a pessoa deixou preparado continua dela.
  await git.commitStaged(message, paths);
}

/** Só desiste de esperar: matar o git no meio deixaria o `index.lock` para trás, e ele ainda pode terminar. */
async function withinLimit(work: Promise<void>): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`O git não respondeu em ${LIMIT_MS / 1000} s, e o commit pode não ter sido feito`)), LIMIT_MS);
  });
  try {
    await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}
