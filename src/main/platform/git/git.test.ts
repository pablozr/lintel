import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GitRepo, gitVersion } from './git';

let dir: string;
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'lintel-git-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('GitRepo', () => {
  it('faz commit só quando há mudança e marca a aprovação com tag', async () => {
    const git = new GitRepo(dir);
    await git.init();
    writeFileSync(join(dir, 'ata.md'), '# ata');
    expect(await git.commitAll('ata: primeira versão')).toBeTruthy();
    expect(await git.commitAll('ata: nada mudou')).toBeNull();

    await git.tag('aprovado/ata/v1', 'Ata aprovada');
    expect(await git.tags()).toEqual(['aprovado/ata/v1']);
    expect((await git.log()).map((c) => c.message)).toEqual(['ata: primeira versão']);
  });

  it('acha o git do sistema', async () => {
    expect(await gitVersion()).toMatch(/^\d+\.\d+/);
  });
});
