import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { GitRepo } from '../../../platform/git';
import type { MeetingCommits } from '../ports';

const LIMIT_MS = 30_000;

/** Um commit que falhou. `files` é como cada arquivo estava: o que mudar depois disso pode ser da pessoa. */
interface Pending {
  paths: readonly string[];
  message: string;
  files: Map<string, string>;
}

export class GitMeetingCommits implements MeetingCommits {
  /** O último commit de cada projeto: dois juntos disputariam o `index.lock` do git. */
  private readonly last = new Map<string, Promise<void>>();
  /** O que ficou sem commit em cada projeto, pelos caminhos. Só na memória. */
  private readonly pending = new Map<string, Map<string, Pending>>();

  commit(projectDir: string, paths: readonly string[], message: string): Promise<void> {
    return this.enqueue(projectDir, () => this.commitOrRemember(projectDir, paths, message));
  }

  async retry(projectDir: string, paths: readonly string[]): Promise<boolean> {
    const failed = this.pending.get(projectDir)?.get(paths.join('\0'));
    if (!failed) return false;
    await this.commit(projectDir, paths, failed.message);
    return true;
  }

  private enqueue(projectDir: string, work: () => Promise<void>): Promise<void> {
    const run = () => withinLimit(work());
    const last = this.last.get(projectDir);
    const turn = last ? last.then(run) : run();
    this.last.set(projectDir, turn.catch(() => undefined));
    // Quem pediu espera 30 s ao todo, com a fila. O commit que passou disso ainda é tentado na vez dele.
    return last ? withinLimit(turn) : turn;
  }

  private async commitOrRemember(projectDir: string, paths: readonly string[], message: string): Promise<void> {
    const pending = this.pending.get(projectDir) ?? new Map<string, Pending>();
    this.pending.set(projectDir, pending);
    const key = paths.join('\0');
    try {
      if (!(await commitPaths(projectDir, paths, message))) {
        // Nada a gravar, ou um hook que recusou calado: aí sobram arquivos.
        const files = await unsaved(projectDir, paths);
        if (files.size) pending.set(key, { paths, message, files });
        else pending.delete(key);
        return;
      }
    } catch (error) {
      pending.set(key, { paths, message, files: await unsaved(projectDir, paths) });
      throw error;
    }
    pending.delete(key);
    // O git voltou a aceitar. Cada um na sua vez da fila, sem quem pediu este commit esperar por eles.
    for (const [other, failed] of pending)
      this.enqueue(projectDir, async () => {
        // Nesse meio-tempo, um commit pedido para os mesmos caminhos pode ter resolvido ou falhado de novo.
        if (pending.get(other) !== failed) return;
        await commitUntouched(projectDir, failed);
        if (pending.get(other) === failed) pending.delete(other);
      }).catch((error: unknown) => console.error('O commit pendente da reunião falhou de novo:', error));
  }
}

/** Os arquivos sem commit nos caminhos, com o tamanho e a data de cada um. */
async function unsaved(projectDir: string, paths: readonly string[]): Promise<Map<string, string>> {
  // Sem a lista, o commit ainda pode ser pedido de novo; só não é refeito sozinho.
  const files = await new GitRepo(projectDir).unstaged(paths).catch((error: unknown) => (console.error(error), []));
  const stamp = (file: string) => stat(join(projectDir, file)).then((s) => `${s.size} ${s.mtimeMs}`, () => 'apagado');
  return new Map(await Promise.all(files.map(async (file) => [file, await stamp(file)] as const)));
}

/** Só os arquivos que continuam como o app os deixou: o que a pessoa mudou por fora espera por ela. */
async function commitUntouched(projectDir: string, { paths, message, files }: Pending): Promise<void> {
  const now = await unsaved(projectDir, paths);
  const same = [...files].filter(([file, stamp]) => now.get(file) === stamp).map(([file]) => `:(literal)${file}`);
  if (same.length) await commitPaths(projectDir, same, message);
}

/** Devolve o hash, ou null se não houve commit. */
async function commitPaths(projectDir: string, paths: readonly string[], message: string): Promise<string | null> {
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
  return commit;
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
