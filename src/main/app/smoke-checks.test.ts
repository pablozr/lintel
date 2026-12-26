import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { audioOutsideGit, copyContains, repairedWav } from './smoke-checks';
import { silence } from './smoke-fixture';

it('rejeita áudio com o tamanho certo e cabeçalho ainda provisório', () => {
  const wav = silence(3);
  expect(repairedWav(wav)).toBe(true);
  for (const offset of [4, 40]) {
    const broken = Buffer.from(wav);
    broken.writeUInt32LE(0, offset);
    expect(repairedWav(broken)).toBe(false);
  }
});

it('detecta WAV no índice e dados em commits antigos, mesmo depois da remoção', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lintel-smoke-git-'));
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Smoke', '-c', 'user.email=smoke@example.org', ...args], { cwd: dir });
  try {
    git('init', '-q');
    writeFileSync(join(dir, 'notas.md'), 'PESSOA_OCULTA_1');
    git('add', '.');
    git('commit', '-qm', 'início');
    const sensitive = (text: string) => text.includes('Mariana Teixeira');
    expect(audioOutsideGit(dir)).toBe(true);
    expect(copyContains(dir, sensitive)).toBe(false);
    writeFileSync(join(dir, 'notas.md'), 'Mariana Teixeira');
    writeFileSync(join(dir, 'mic.WAV'), silence(1));
    git('add', '-f', 'mic.WAV', 'notas.md');
    expect(audioOutsideGit(dir)).toBe(false);
    git('commit', '-qm', 'reunião');
    git('rm', '-q', 'mic.WAV', 'notas.md');
    git('commit', '-qm', 'remoção');
    expect(audioOutsideGit(dir)).toBe(false);
    expect(copyContains(dir, sensitive)).toBe(true);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});
