import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GitRepo, IgnoredNotice } from '../../../platform/git';
import { GitArtifactCommits } from './git-artifact-commits';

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
  const commits = new GitArtifactCommits();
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
  await expect(new GitArtifactCommits().commit(dir, ['modelo/a.yaml'], 'modelo')).rejects.toThrow('ignored by one of your .gitignore');
  expect(await git.staged(['.'])).toEqual(before);
});
