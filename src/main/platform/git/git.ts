import { simpleGit, type SimpleGit } from 'simple-git';

export interface CommitInfo {
  hash: string;
  date: string;
  message: string;
}

/** Identidade usada quando o usuário não configurou `user.name` e `user.email` no git. */
const fallbackIdentity = { name: 'Lintel', email: 'lintel@localhost' };

/** O git do sistema (ADR-0008). Cada instância trabalha numa pasta de projeto. */
export class GitRepo {
  private readonly git: SimpleGit;

  constructor(readonly dir: string) {
    this.git = simpleGit({ baseDir: dir });
  }

  /** `git init` com a branch `main` e identidade local se a global não existir. */
  async init(): Promise<void> {
    await this.git.init(['--initial-branch=main']);
    const email = await this.git.getConfig('user.email');
    if (!email.value) {
      await this.git.addConfig('user.name', fallbackIdentity.name);
      await this.git.addConfig('user.email', fallbackIdentity.email);
    }
  }

  /** Adiciona tudo e faz o commit. Não faz nada se não houver mudança. */
  async commitAll(message: string): Promise<string | null> {
    await this.git.add(['-A']);
    const status = await this.git.status();
    if (status.isClean()) return null;
    const result = await this.git.commit(message);
    return result.commit || null;
  }

  /** Tag anotada, usada para marcar uma aprovação (ADR-0008). */
  async tag(name: string, message: string): Promise<void> {
    await this.git.addAnnotatedTag(name, message);
  }

  async tags(): Promise<string[]> {
    return (await this.git.tags()).all;
  }

  /** Commits que mexeram no caminho, do mais novo para o mais antigo. */
  async log(path?: string): Promise<CommitInfo[]> {
    const log = await this.git.log(path ? { file: path } : {});
    return log.all.map((entry) => ({ hash: entry.hash, date: entry.date, message: entry.message }));
  }

  /** Põe o caminho como estava no commit, inclusive apagando o que foi criado depois. */
  async restorePath(hash: string, path: string): Promise<void> {
    await this.git.raw(['restore', `--source=${hash}`, '--staged', '--worktree', '--', path]);
  }
}

/** Versão do git do sistema, ou null se ele não estiver instalado. */
export async function gitVersion(): Promise<string | null> {
  try {
    const version = await simpleGit().version();
    return version.installed ? `${version.major}.${version.minor}.${version.patch}` : null;
  } catch {
    return null;
  }
}
