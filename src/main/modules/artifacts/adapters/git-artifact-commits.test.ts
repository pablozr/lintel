import { mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GitRepo } from '../../../platform/git';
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
