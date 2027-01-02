import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GitRepo } from '../../../platform/git';
import { FsArtifactFiles } from '../adapters/fs-artifact-files';
import { GitArtifactCommits } from '../adapters/git-artifact-commits';
import { CONSTITUTION_FILE } from '../domain/constitution';
import type { ArtifactsDeps } from '../ports';
import { saveConstitution } from './save-constitution';

let dir: string;
let git: GitRepo;
const save = () =>
  saveConstitution(
    { stages: { stage: async () => ({ dir }) }, files: new FsArtifactFiles(), commits: new GitArtifactCommits({ check: async () => undefined }) } as unknown as ArtifactsDeps,
    'p',
    [{ id: '', text: 'O banco é PostgreSQL.', forbids: [] }],
  );

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-constituicao-'));
  git = new GitRepo(dir);
  await git.init({ anonymous: true });
  writeFileSync(join(dir, 'base.md'), 'base');
  await git.commitAll('base');
});
afterEach(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

it('se só o commit falha, diz que salvou, e salvar de novo faz o commit, sem levar o resto', async () => {
  writeFileSync(join(dir, 'meu.md'), 'da pessoa');
  const lock = join(dir, '.git/index.lock');
  writeFileSync(lock, '');
  await expect(save()).rejects.toThrow(/^A mudança foi salva, mas falta registrá-la no histórico do projeto \(git\)\. Para registrar, salve de novo\. Motivo: /);
  rmSync(lock);
  expect(await save()).toHaveLength(1);
  expect(await git.changes()).toEqual([{ path: 'meu.md', untracked: true }]);
  await save();
  expect(await git.log(CONSTITUTION_FILE)).toHaveLength(1);
});

it('o hook que recusa sem dizer nada também vira erro, e não deixa nada preparado', async () => {
  const hook = join(dir, '.git/hooks/pre-commit');
  writeFileSync(hook, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  await expect(save()).rejects.toThrow('O commit foi recusado sem explicação');
  expect(await git.changes()).toEqual([{ path: CONSTITUTION_FILE, untracked: true }]);
});

it('o texto cru do git não chega à tela, e o do hook chega', async () => {
  const hook = join(dir, '.git/hooks/pre-commit');
  writeFileSync(hook, '#!/bin/sh\necho "error: falta a regra 3" >&2\nexit 1\n', { mode: 0o755 });
  await expect(save()).rejects.toThrow('error: falta a regra 3');
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  writeFileSync(join(dir, '.git/index'), 'lixo');
  await expect(save()).rejects.toThrow(/Motivo: O git recusou o registro\. [^:]*$/);
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});
