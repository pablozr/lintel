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
  const underway = await git.underway();
  // Antes de preparar: cancelar a operação apagaria do disco a reunião preparada ou já em commit.
  if (underway) throw new Error(`Há um ${underway} em andamento neste repositório. Conclua-o ou cancele-o`);
  const [head, before] = await Promise.all([git.head(), git.staged(paths)]);
  let commit: string | null = null;
  try {
    await git.stage(paths);
    // Só os caminhos da reunião: o que a pessoa deixou preparado continua dela.
    commit = await git.commitStaged(message, paths);
  } finally {
    // Sem erro também: o hook que recusa calado não vira erro.
    if (!commit) await undoStage(git, paths, head, before).catch((next: unknown) => console.error('O stage da reunião não voltou:', next));
  }
}

/** Preparada e sem commit, a reunião sumiria do disco num `merge --abort` ou `reset --hard` da pessoa. */
async function undoStage(git: GitRepo, paths: readonly string[], head: string | null, before: Map<string, string[]>): Promise<void> {
  // O commit pode ter entrado antes do erro: o stage antigo, aí, tiraria dele os arquivos.
  if ((await git.head()) === head) await git.restoreStaged(paths, before);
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
