import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleGit, type SimpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readableText } from '../../../platform/errors';
import { GitRepo, IgnoredNotice } from '../../../platform/git';
import { GitMeetingCommits } from './git-meeting-commits';

const quiet = { check: async () => undefined };
let dir: string;
let git: SimpleGit;
const write = (path: string, text: string) => writeFileSync(join(dir, path), text);
const read = (path: string) => readFileSync(join(dir, path), 'utf8');
const commitA = () => new GitMeetingCommits(quiet).commit(dir, ['reunioes/a'], 'grava a');
const index = () => git.raw(['ls-files', '-s']);

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-stage-'));
  await new GitRepo(dir).init({ anonymous: true });
  git = simpleGit(dir);
  await git.addConfig('core.autocrlf', 'false');
  mkdirSync(join(dir, 'reunioes/a'), { recursive: true });
});
afterEach(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

it('a reunião que o git ignora fica no disco, sem commit forçado, e a pessoa é avisada', async () => {
  write('.gitignore', 'reunioes/\n');
  write('reunioes/a/meta.yaml', 'id: a\n');
  const shown: string[] = [];
  await new GitMeetingCommits(new IgnoredNotice((text) => shown.push(text))).commit(dir, ['reunioes/a'], 'grava a');
  expect(shown).toHaveLength(1);
  expect(read('reunioes/a/meta.yaml')).toBe('id: a\n');
  expect(await index()).toBe('');
});

it('com só os .md ignorados, o resto entra no commit e a pessoa é avisada do que ficou de fora', async () => {
  write('.gitignore', '*.md\n');
  write('reunioes/a/meta.yaml', 'id: a\n');
  write('reunioes/a/notas.md', 'novas');
  const shown: string[] = [];
  await new GitMeetingCommits(new IgnoredNotice((text) => shown.push(text))).commit(dir, ['reunioes/a'], 'grava a');
  expect((await git.raw(['show', '--format=', '--name-only', 'HEAD'])).trim()).toBe('reunioes/a/meta.yaml');
  expect(shown.join()).toContain('“reunioes/a/notas.md”');
});

it('a reunião já versionada que passou a ser ignorada: o erro diz isso, e o stage não muda', async () => {
  write('reunioes/a/notas.md', 'velhas');
  await git.add('.').commit('base');
  write('.gitignore', 'reunioes/\n');
  write('reunioes/a/notas.md', 'novas');
  const before = await index();
  const error: unknown = await commitA().catch((e: unknown) => e);
  expect(readableText(error)).toMatch(/^Este projeto manda o git ignorar/);
  expect(await index()).toBe(before);
  expect(read('reunioes/a/notas.md')).toBe('novas');
});

it('o que a pessoa deixou preparado não entra no commit da reunião', async () => {
  write('meu.md', 'preparado');
  await git.add('meu.md');
  write('meu.md', 'mudado depois');
  write('reunioes/a/meta.yaml', 'id: a\n');

  await commitA();

  expect((await git.raw(['show', '--format=', '--name-only', 'HEAD'])).trim()).toBe('reunioes/a/meta.yaml');
  expect((await git.raw(['diff', '--cached', '--name-only'])).trim()).toBe('meu.md');
  expect(await git.raw(['show', ':meu.md'])).toBe('preparado');
});

describe('com uma operação da pessoa pela metade', () => {
  const quiet = (...args: string[]) => git.raw(args).catch(() => '');

  /** Duas branches que mudam `texto.md` e a ata da reunião; a `outra` ainda traz uma reunião nova. */
  beforeEach(async () => {
    write('texto.md', 'base\n');
    write('reunioes/a/ata.md', 'base\n');
    await git.add('.').commit('base');
    await git.checkoutLocalBranch('outra');
    write('texto.md', 'outra\n');
    write('reunioes/a/do-merge.md', 'veio da outra\n');
    await git.add('.').commit('outra');
    await git.checkout('main');
  });
  const conflicting = async () => {
    write('texto.md', 'main\n');
    await git.add('.').commit('main');
  };
  const resolve = async () => {
    write('texto.md', 'resolvido\n');
    await git.add('texto.md');
  };

  it.each<[string, string, () => Promise<unknown>, string[]]>([
    ['merge limpo', 'merge', () => quiet('merge', '--no-ff', '--no-commit', 'outra'), ['merge', '--abort']],
    ['merge com conflito', 'merge', () => conflicting().then(() => quiet('merge', 'outra')), ['merge', '--abort']],
    ['merge resolvido', 'merge', () => conflicting().then(() => quiet('merge', 'outra')).then(resolve), ['merge', '--abort']],
    ['cherry-pick com conflito', 'cherry-pick', () => conflicting().then(() => quiet('cherry-pick', 'outra')), ['cherry-pick', '--abort']],
    ['revert com conflito', 'revert', () => conflicting().then(resolve).then(() => git.commit('depois')).then(() => quiet('revert', '--no-edit', 'HEAD~1')), ['revert', '--abort']],
    ['rebase com conflito', 'rebase', () => conflicting().then(() => quiet('rebase', 'outra')), ['rebase', '--abort']],
    ['rebase resolvido', 'rebase', () => conflicting().then(() => quiet('rebase', 'outra')).then(resolve), ['rebase', '--abort']],
    ['rebase pelo apply', 'rebase', () => conflicting().then(() => quiet('rebase', '--apply', 'outra')), ['rebase', '--abort']],
  ])('%s: diz o que fazer, não mexe no stage, e cancelar não apaga a reunião', async (_, name, begin, abort) => {
    await begin();
    const before = await index();
    const files = ['meta.yaml', 'notas.md', 'captura.json', 'transcricao.json'];
    for (const file of files) write(`reunioes/a/${file}`, file);

    await expect(commitA()).rejects.toThrow(`Há um ${name} em andamento neste repositório. Conclua-o ou cancele-o`);
    expect(await index()).toBe(before);

    await git.raw(abort);
    expect(files.map((file) => read(`reunioes/a/${file}`))).toEqual(files);
    await commitA();
    expect((await git.raw(['show', '--format=', '--name-only', 'HEAD'])).trim().split('\n')).toHaveLength(files.length);
  });
});

describe('com o commit recusado', () => {
  const refuse = () => {
    mkdirSync(join(dir, '.git/hooks'), { recursive: true });
    writeFileSync(join(dir, '.git/hooks/pre-commit'), '#!/bin/sh\necho recusado >&2\nexit 1\n', { mode: 0o755 });
  };

  it('o stage volta ao que era, com o que a pessoa já tinha preparado da reunião', async () => {
    for (const file of ['ata.md', 'some.md']) write(`reunioes/a/${file}`, 'base');
    await git.add('.').commit('base');
    write('reunioes/a/ata.md', 'preparada');
    write('reunioes/a/à mão.md', 'preparada');
    await git.add('.');
    const before = await index();
    write('reunioes/a/ata.md', 'mudada depois');
    write('reunioes/a/notas.md', 'novas');
    rmSync(join(dir, 'reunioes/a/some.md'));
    refuse();

    await expect(commitA()).rejects.toThrow('recusado');
    expect(await index()).toBe(before);
    expect(read('reunioes/a/ata.md')).toBe('mudada depois');
    await git.raw(['reset', '--hard']);
    expect(read('reunioes/a/notas.md')).toBe('novas');
  });

  it('o hook que recusa calado também não deixa a reunião preparada', async () => {
    write('reunioes/a/notas.md', 'novas');
    mkdirSync(join(dir, '.git/hooks'), { recursive: true });
    writeFileSync(join(dir, '.git/hooks/pre-commit'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    await expect(commitA()).rejects.toThrow('O commit foi recusado sem explicação');
    expect(await index()).toBe('');
  });

  it('o `index.lock` de outro programa: espera ele soltar para devolver o stage, e não o apaga se ele não soltar', async () => {
    write('reunioes/a/notas.md', 'novas');
    const before = await index();
    const lock = join(dir, '.git/index.lock');
    let release = true;
    vi.spyOn(GitRepo.prototype, 'commitStaged').mockImplementation(async () => {
      writeFileSync(lock, '');
      if (release) setTimeout(() => rmSync(lock), 500);
      throw new Error('recusado');
    });
    await expect(commitA()).rejects.toThrow('recusado');
    expect(await index()).toEqual(before);

    release = false;
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(commitA()).rejects.toThrow('recusado');
    expect(log).toHaveBeenCalledOnce();
    expect(existsSync(lock)).toBe(true);
    vi.restoreAllMocks();
  });

  it('o commit que entrou antes do erro não perde os arquivos no stage', async () => {
    write('reunioes/a/notas.md', 'novas');
    const real = GitRepo.prototype.commitStaged;
    const late = vi.spyOn(GitRepo.prototype, 'commitStaged').mockImplementation(async function (this: GitRepo, ...args) {
      await real.apply(this, args);
      throw new Error('depois do commit');
    });
    await expect(commitA()).rejects.toThrow('depois do commit');
    late.mockRestore();
    expect(await git.raw(['status', '--porcelain'])).toBe('');
  });

  it('num projeto dentro de outro repositório, e sem nenhum commit ainda', async () => {
    mkdirSync(join(dir, 'sub/reunioes/a'), { recursive: true });
    write('sub/reunioes/a/notas.md', 'novas');
    refuse();
    await expect(new GitMeetingCommits(quiet).commit(join(dir, 'sub'), ['reunioes/a'], 'grava a')).rejects.toThrow('recusado');
    expect(await index()).toBe('');
  });

  it('o conflito que a pessoa ainda não resolveu na reunião continua marcado', async () => {
    write('reunioes/a/ata.md', 'base\n');
    await git.add('.').commit('base');
    write('reunioes/a/ata.md', 'guardada\n');
    await git.stash();
    write('reunioes/a/ata.md', 'main\n');
    await git.add('.').commit('main');
    await git.raw(['stash', 'pop']).catch(() => '');
    const before = await index();
    expect(before.trim().split('\n')).toHaveLength(3);
    refuse();
    await expect(commitA()).rejects.toThrow('recusado');
    expect(await index()).toBe(before);
  });

  it('se o stage não volta, o erro que aparece é o do commit', async () => {
    write('reunioes/a/notas.md', 'novas');
    mkdirSync(join(dir, '.git/hooks'), { recursive: true });
    writeFileSync(join(dir, '.git/hooks/pre-commit'), '#!/bin/sh\necho presa > .git/index.lock\necho recusado >&2\nexit 1\n', { mode: 0o755 });
    await expect(commitA()).rejects.toThrow('recusado');
    expect(existsSync(join(dir, 'reunioes/a/notas.md'))).toBe(true);
  });
});
