import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GitRepo, IgnoredNotice } from '../../../platform/git';
import { GitArtifactCommits } from './git-artifact-commits';

const quiet = new IgnoredNotice(() => undefined);
let dir: string;
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'lintel-commits-'))));
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

it('lê o arquivo de um commit uma vez só, e outro commit nunca recebe o texto dele', async () => {
  const git = new GitRepo(dir);
  await git.init();
  const save = async (text: string) => {
    writeFileSync(join(dir, 'r.yaml'), text);
    await git.commitAll(text);
    return (await git.lastCommit('r.yaml'))!;
  };
  const first = await save('v1');
  const fileAt = vi.spyOn(GitRepo.prototype, 'fileAt');
  const commits = new GitArtifactCommits(quiet);
  expect(await Promise.all([commits.read(dir, first, 'r.yaml'), commits.read(dir, first, 'r.yaml')])).toEqual(['v1', 'v1']);
  const second = await save('v2');
  expect(await commits.read(dir, second, 'r.yaml')).toBe('v2');
  expect(await commits.read(dir, first, 'r.yaml')).toBe('v1');
  expect(await commits.read(dir, first, 'outro.yaml')).toBeNull();
  expect(fileAt).toHaveBeenCalledTimes(3);
});

it('o arquivo que o git ignora fica no disco, sem commit forçado, e a pessoa é avisada', async () => {
  const git = new GitRepo(dir);
  await git.init();
  writeFileSync(join(dir, '.gitignore'), 'pauta.yaml\n');
  writeFileSync(join(dir, 'pauta.yaml'), 'a');
  const shown: string[] = [];
  const commits = new GitArtifactCommits(new IgnoredNotice((text) => shown.push(text)));
  await commits.commit(dir, ['pauta.yaml'], 'pauta');
  expect(shown).toHaveLength(1);
  expect(await git.listFiles(['.'])).toEqual([]);
});

it('o arquivo já versionado que passou a ser ignorado: dá erro, e o stage da pessoa não muda', async () => {
  const git = new GitRepo(dir);
  await git.init();
  mkdirSync(join(dir, 'modelo'));
  writeFileSync(join(dir, 'modelo/a.yaml'), 'velho');
  await git.commitAll('modelo');
  writeFileSync(join(dir, 'modelo/a.yaml'), 'preparado pela pessoa');
  await git.stage(['modelo/a.yaml']);
  writeFileSync(join(dir, '.gitignore'), 'modelo/\n');
  writeFileSync(join(dir, 'modelo/a.yaml'), 'novo');
  const before = await git.staged(['.']);
  await expect(new GitArtifactCommits(quiet).commit(dir, ['modelo/a.yaml'], 'modelo')).rejects.toThrow('ignored by one of your .gitignore');
  expect(await git.staged(['.'])).toEqual(before);
});

describe('commit recusado por um hook', () => {
  let git: GitRepo;
  const write = (path: string, text: string) => writeFileSync(join(dir, path), text);
  const refuse = (before = '') => {
    mkdirSync(join(dir, '.git/hooks'), { recursive: true });
    writeFileSync(join(dir, '.git/hooks/pre-commit'), `#!/bin/sh\n${before}\necho recusado >&2\nexit 1\n`, { mode: 0o755 });
  };
  const commit = (...paths: string[]) => new GitArtifactCommits(quiet).commit(dir, paths, 'pauta');
  beforeEach(async () => {
    git = new GitRepo(dir);
    await git.init({ anonymous: true });
  });

  it('o que a pessoa tinha preparado no mesmo arquivo continua preparado', async () => {
    write('pauta.yaml', 'v1');
    await git.commitAll('base');
    write('pauta.yaml', 'so no stage');
    await git.stage(['pauta.yaml']);
    write('pauta.yaml', 'do app');
    const before = await git.staged(['.']);
    refuse();
    await expect(commit('pauta.yaml')).rejects.toThrow('recusado');
    expect(await git.staged(['.'])).toEqual(before);
    expect(readFileSync(join(dir, 'pauta.yaml'), 'utf8')).toBe('do app');
  });

  it.each(['com', 'sem'])('arquivo novo, apagado e renomeado, num repositório %s commit: o stage volta', async (kind) => {
    for (const name of ['apagado.md', 'velho.md']) write(name, name);
    if (kind === 'com') await git.commitAll('base');
    else await git.stage(['apagado.md']);
    renameSync(join(dir, 'velho.md'), join(dir, 'nome novo.md'));
    await git.stage(['.']);
    rmSync(join(dir, 'apagado.md'));
    write('novo.md', 'novo');
    write('nome novo.md', 'mudado depois');
    const before = await git.staged(['.']);
    refuse();
    await expect(commit('.')).rejects.toThrow('recusado');
    expect(await git.staged(['.'])).toEqual(before);
  });

  it('se outro commit entrou no meio em outro arquivo, o stage da pessoa volta do mesmo jeito', async () => {
    write('pauta.yaml', 'v1');
    await git.commitAll('base');
    write('pauta.yaml', 'so no stage');
    await git.stage(['pauta.yaml']);
    write('pauta.yaml', 'do app');
    const before = await git.staged(['pauta.yaml']);
    vi.spyOn(GitRepo.prototype, 'commitStaged').mockImplementationOnce(async () => {
      await simpleGit(dir).raw(['commit', '-q', '--allow-empty', '--only', '-m', 'de outro']);
      throw new Error('recusado');
    });
    await expect(commit('pauta.yaml')).rejects.toThrow('recusado');
    expect(await git.staged(['pauta.yaml'])).toEqual(before);
  });

  it('o `index.lock` de outro programa: espera ele soltar para devolver o stage, e não o apaga se ele não soltar', async () => {
    write('pauta.yaml', 'preparado');
    await git.stage(['pauta.yaml']);
    write('pauta.yaml', 'do app');
    const before = await git.staged(['.']);
    const lock = join(dir, '.git/index.lock');
    let release = true;
    vi.spyOn(GitRepo.prototype, 'commitStaged').mockImplementation(async () => {
      writeFileSync(lock, '');
      if (release) setTimeout(() => rmSync(lock), 500);
      throw new Error('recusado');
    });
    await expect(commit('pauta.yaml')).rejects.toThrow('recusado');
    expect(await git.staged(['.'])).toEqual(before);

    release = false;
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(commit('pauta.yaml')).rejects.toThrow('recusado');
    expect(log).toHaveBeenCalledOnce();
    expect(existsSync(lock)).toBe(true);
    vi.restoreAllMocks();
  });

  it('se o commit entrou antes do erro, o stage antigo não desfaz nada', async () => {
    write('pauta.yaml', 'v1');
    await git.commitAll('base');
    write('pauta.yaml', 'do app');
    const real = GitRepo.prototype.commitStaged;
    vi.spyOn(GitRepo.prototype, 'commitStaged').mockImplementationOnce(async function (this: GitRepo, ...args) {
      await real.apply(this, args);
      throw new Error('depois do commit');
    });
    await expect(commit('pauta.yaml')).rejects.toThrow('depois do commit');
    expect(await git.changes()).toEqual([]);
  });
});
