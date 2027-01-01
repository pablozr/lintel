import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleGit } from 'simple-git';
import { expect, it } from 'vitest';
import { GitRepo } from '../../../platform/git';
import { GitMeetingCommits } from './git-meeting-commits';

it('com o git de verdade, o que a pessoa deixou preparado não entra no commit da reunião', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lintel-stage-'));
  try {
    await new GitRepo(dir).init({ anonymous: true });
    const git = simpleGit(dir);
    writeFileSync(join(dir, 'meu.md'), 'preparado');
    await git.add('meu.md');
    writeFileSync(join(dir, 'meu.md'), 'mudado depois');
    mkdirSync(join(dir, 'reunioes/a'), { recursive: true });
    writeFileSync(join(dir, 'reunioes/a/meta.yaml'), 'id: a\n');

    await new GitMeetingCommits().commit(dir, ['reunioes/a'], 'grava a');

    expect((await git.raw(['show', '--format=', '--name-only', 'HEAD'])).trim()).toBe('reunioes/a/meta.yaml');
    expect((await git.raw(['diff', '--cached', '--name-only'])).trim()).toBe('meu.md');
    expect(await git.raw(['show', ':meu.md'])).toBe('preparado');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
