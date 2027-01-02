import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleGit } from 'simple-git';
import { expect, it } from 'vitest';
import { GitRedactedCopy } from './git-redacted-copy';

it.each(['modelo', 'Modelo'])('não leva %s/, o modelo do PDF, para a cópia que o agente lê', async (folder) => {
  const root = mkdtempSync(join(tmpdir(), 'lintel-copia-'));
  const project = join(root, 'projeto');
  mkdirSync(join(project, folder), { recursive: true });
  await simpleGit(project).init();
  writeFileSync(join(project, 'requisitos.md'), 'texto');
  writeFileSync(join(project, folder, 'documento.yaml'), 'empresa: ACME\n');
  writeFileSync(join(project, folder, 'logotipo.png'), Buffer.from([0x89, 0x50, 0]));

  await simpleGit(project).add('-A');
  const copies = new GitRedactedCopy(join(root, 'copias'));
  const dir = copies.dir('p1', 'lista', 'requisitos');
  const leftOut = await copies.refresh(project, dir, { path: (path) => path, content: (_path, text) => text }, ['requisitos/']);

  expect(existsSync(join(dir, 'requisitos.md'))).toBe(true);
  expect(existsSync(join(dir, folder))).toBe(false);
  expect(leftOut).toEqual([]);
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});
