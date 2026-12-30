import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GitRedactedCopy } from './git-redacted-copy';

/** Caminhos que recusam gravação a partir da enésima vez. */
const locked = new Map<string, number>();

vi.mock('node:fs/promises', async (original) => {
  const fs = await original<typeof import('node:fs/promises')>();
  return {
    ...fs,
    writeFile: (async (path, data) => {
      const left = locked.get(String(path));
      if (left === 0) throw Object.assign(new Error('EBUSY: arquivo preso'), { code: 'EBUSY' });
      if (left !== undefined) locked.set(String(path), left - 1);
      return fs.writeFile(path, data);
    }) as typeof fs.writeFile,
  };
});

let dir: string;
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'restaurar-'))));
afterEach(async () => {
  locked.clear();
  await rm(dir, { recursive: true, force: true, maxRetries: 5 });
});

it('diz quais arquivos não voltaram quando a restauração também falha', async () => {
  const [a, b, fromA, fromB] = ['a.md', 'b.md', 'novo-a', 'novo-b'].map((name) => join(dir, name)) as [string, string, string, string];
  writeFileSync(a, 'antes a');
  writeFileSync(b, 'antes b');
  writeFileSync(fromA, 'depois a');
  writeFileSync(fromB, 'depois b');
  // `a` aceita a gravação nova e recusa a volta; `b` recusa tudo.
  locked.set(a, 1);
  locked.set(b, 0);

  const copy = new GitRedactedCopy(dir);
  const error = await copy.bringBack([{ from: fromA, to: a }, { from: fromB, to: b }], (text) => text).catch((e: Error) => e);

  expect((error as Error).message).toContain('EBUSY');
  expect((error as Error).message).toContain(`Não voltaram ao que eram: ${a}`);
  expect((error as Error).message).not.toContain(b);
  expect(readFileSync(a, 'utf8')).toBe('depois a');
});
