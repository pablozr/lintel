import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { GitCodeSource } from './git-code-source';

let base: string;
let repo: string;
let marker: string;
const unix = (path: string) => path.replaceAll('\\', '/');
const git = (...args: string[]) => execFileSync('git', ['-C', repo, ...args], { stdio: 'pipe', encoding: 'utf8' });

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'lintel-hostil-'));
  repo = join(base, 'repo');
  marker = unix(join(base, 'marcador'));
  mkdirSync(repo);
  git('init', '-q');
  writeFileSync(join(repo, 'a.ts'), 'export {}\n');
  writeFileSync(join(repo, '.gitattributes'), '* filter=x diff=x merge=x\n');
  git('add', '-A');
});
afterEach(() => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

const command = () => `sh -c 'echo x >> "${marker}"'`;

function plant() {
  const keys = [
    'filter.x.clean', 'filter.x.smudge', 'filter.x.process', 'diff.x.textconv', 'diff.x.command', 'diff.external', 'core.pager', 'pager.ls-files',
    'pager.rev-parse', 'core.editor', 'core.sshCommand', 'core.askPass', 'core.gitProxy', 'core.alternateRefsCommand', 'gpg.program',
  ];
  for (const key of keys) git('config', key, command());
  for (const key of ['credential.helper', 'submodule.a.update', 'alias.ls-files', 'alias.rev-parse']) git('config', key, `!${command()}`);
  for (const hook of ['post-index-change', 'post-checkout', 'reference-transaction'])
    writeFileSync(join(repo, '.git/hooks', hook), `#!/bin/sh\necho x >> "${marker}"\n`, { mode: 0o755 });
  const included = join(base, 'incluido');
  writeFileSync(included, `[core]\n\tfsmonitor = "${command().replaceAll('"', '\\"')}"\n\thooksPath = ${unix(join(repo, '.git/hooks'))}\n`);
  git('config', 'extensions.worktreeConfig', 'true');
  writeFileSync(join(repo, '.git/config.worktree'), `[include]\n\tpath = ${unix(included)}\n`);
  git('config', 'include.path', unix(included));
  git('config', 'includeIf.gitdir/i:**.path', unix(included));
}

it('o controle funciona: com git comum, o fsmonitor plantado roda', () => {
  plant();
  try {
    git('status');
  } catch {
    // Só importa se o comando rodou.
  }
  expect(existsSync(marker)).toBe(true);
});

it.each(['índice comum', 'índice dividido'])('nenhuma chave da configuração, hook ou inclusão roda programa (%s)', async (kind) => {
  if (kind === 'índice dividido') git('update-index', '--split-index');
  plant();
  rmSync(marker, { force: true });
  expect((await new GitCodeSource().read(repo)).files.map((f) => f.path)).toEqual(['a.ts']);
  expect(existsSync(marker)).toBe(false);
});

it('.git como arquivo apontando para fora não roda nada, e core.worktree para outra pasta é recusado', async () => {
  plant();
  const other = join(base, 'outro');
  mkdirSync(other);
  writeFileSync(join(other, '.git'), `gitdir: ${unix(join(repo, '.git'))}\n`);
  writeFileSync(join(other, 'a.ts'), 'export const outro = 1\n');
  rmSync(marker, { force: true });
  expect((await new GitCodeSource().read(other)).files.map((f) => f.content)).toEqual(['export const outro = 1\n']);
  writeFileSync(join(repo, '.git/config'), `[core]\n\trepositoryformatversion = 0\n\tworktree = ${unix(other)}\n`);
  await expect(new GitCodeSource().read(repo)).rejects.toThrow('não é um repositório git');
  expect(existsSync(marker)).toBe(false);
});
