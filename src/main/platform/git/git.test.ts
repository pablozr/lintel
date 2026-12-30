import { mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GitRepo, gitVersion } from './git';

let dir: string;
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'lintel-git-'))));
afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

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

  it('não tem histórico inteiro quando só as tags têm commit', async () => {
    const git = new GitRepo(dir);
    await git.init();
    writeFileSync(join(dir, 'ata.md'), '# ata');
    await git.commitAll('ata');
    await git.tag('aprovado/ata/v1', 'Ata aprovada');
    expect(await git.hasFullHistory()).toBe(true);
    await simpleGit(dir).raw(['checkout', '--orphan', 'vazia']);
    expect(await git.hasFullHistory()).toBe(false);
  });

  it('lê o arquivo como estava num commit', async () => {
    const git = new GitRepo(dir);
    await git.init();
    writeFileSync(join(dir, 'ata.md'), 'versão 1');
    const first = (await git.commitAll('v1')) ?? '';
    writeFileSync(join(dir, 'ata.md'), 'versão 2');
    await git.commitAll('v2');
    expect(await git.fileAt(first, 'ata.md')).toBe('versão 1');
    expect(await git.fileAt(first, 'outro.md')).toBeNull();
  });

  it('detecta edições manuais, arquivos novos e alterações preparadas só na etapa de entrada', async () => {
    const git = new GitRepo(dir);
    await git.init();
    const file = join(dir, 'ata.md');
    writeFileSync(file, 'v1');
    expect(await git.hasChanges(['ATA.md'])).toBe(true);
    await git.commitAll('ata');
    writeFileSync(join(dir, 'outro.md'), 'outro');
    expect(await git.hasChanges(['ata.md'])).toBe(false);
    writeFileSync(file, 'v2');
    expect(await git.hasChanges(['ata.md'])).toBe(true);
    await git.stage(['ata.md']);
    expect(await git.hasChanges(['ata.md'])).toBe(true);
  });

  it('acha o git do sistema', async () => {
    expect(await gitVersion()).toMatch(/^\d+\.\d+/);
  });
});
