import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { GitRepo, type IgnoredNotice } from '../../../platform/git';
import type { ProjectWorkspace } from '../ports';
import { crossesLink } from './links';

export class GitWorkspace implements ProjectWorkspace {
  constructor(private readonly notice: Pick<IgnoredNotice, 'check'>) {}

  async changedFiles(dir: string): Promise<string[]> {
    return [...new Set((await new GitRepo(dir).changes()).map((change) => change.path))];
  }

  discard(dir: string, paths: readonly string[]): Promise<void> {
    return paths.length ? new GitRepo(dir).discard(paths) : Promise.resolve();
  }

  stage(dir: string, paths: readonly string[]): Promise<string> {
    return new GitRepo(dir).stage(paths);
  }

  commitStaged(dir: string, message: string): Promise<string | null> {
    return new GitRepo(dir).commitStaged(message);
  }

  async commitAll(dir: string, message: string, forced: readonly string[] = []): Promise<string | null> {
    const git = new GitRepo(dir);
    await git.stageIgnored(forced);
    return git.commitAll(message);
  }

  ignoredFiles(dir: string, paths: readonly string[]): Promise<string[]> {
    return new GitRepo(dir).leftOut(paths);
  }

  coveredByIgnore(dir: string, paths: readonly string[]): Promise<string[]> {
    return new GitRepo(dir).ignored(paths);
  }

  async ignoredLinks(dir: string, folders: readonly string[]): Promise<string[]> {
    const linked: string[] = [];
    for (const folder of folders)
      // Um documento qualquer dentro dela: a regra pode cobrir a pasta (`ata/`) ou só o que ela tem (`ata/*`).
      if (folder.endsWith('/') && (await crossesLink(dir, folder)) && (await this.coveredByIgnore(dir, [`${folder}documento.md`])).length) linked.push(folder);
    return linked;
  }

  watchedFiles(dir: string, paths: readonly string[]): Promise<string[]> {
    return new GitRepo(dir).watched(paths);
  }

  sameAsCommitted(dir: string, paths: readonly string[]): Promise<(path: string, text: string) => boolean> {
    return new GitRepo(dir).sameAsHead(paths);
  }

  noticeIgnored(dir: string, paths: readonly string[]): Promise<void> {
    return this.notice.check(new GitRepo(dir), paths);
  }

  async readText(dir: string, path: string): Promise<string | null> {
    const file = join(dir, path);
    const info = await lstat(file).catch(() => null);
    return info?.isFile() ? readFile(file, 'utf8') : null;
  }

  listFiles(dir: string, folders: readonly string[]): Promise<string[]> {
    return new GitRepo(dir).listFiles(folders);
  }

  /** Acrescenta os padrões ao `.git/info/exclude`, que vale só nesta cópia do repositório. */
  async ignoreLocally(dir: string, patterns: readonly string[]): Promise<void> {
    const file = join(dir, '.git', 'info', 'exclude');
    const current = await readFile(file, 'utf8').catch(() => '');
    const lines = new Set(current.split(/\r?\n/));
    const missing = patterns.map((p) => `/${p}`).filter((p) => !lines.has(p));
    if (!missing.length) return;
    await mkdir(dirname(file), { recursive: true });
    const prefix = current && !current.endsWith('\n') ? '\n' : '';
    await writeFile(file, `${current}${prefix}# Pastas dos provedores de IA (Lintel)\n${missing.join('\n')}\n`);
  }
}
