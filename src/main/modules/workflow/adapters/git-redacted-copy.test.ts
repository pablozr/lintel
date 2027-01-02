import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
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

it('confere cada arquivo sem versão logo antes de gravar: o que mudou enquanto os outros eram gravados fica', async () => {
  const root = mkdtempSync(join(tmpdir(), 'lintel-copia-'));
  const at = (name: string) => join(root, name);
  for (const name of ['a', 'b', 'c']) {
    writeFileSync(at(name), 'velho');
    writeFileSync(at(`${name}-novo`), 'do agente');
  }
  const edit = (now: string | null) => (writeFileSync(at('b'), 'da pessoa'), now === 'velho');
  const left = await new GitRedactedCopy(at('copias')).bringBack(
    root,
    [
      { from: at('a-novo'), to: 'a', unchanged: edit },
      { from: at('b-novo'), to: 'b', unchanged: (now) => now === 'velho' },
      { from: at('c-novo'), to: 'c' },
    ],
    (text) => text,
  );
  expect(left).toEqual({ kept: ['b'], linked: [] });
  expect(['a', 'b', 'c'].map((name) => readFileSync(at(name), 'utf8'))).toEqual(['do agente', 'da pessoa', 'do agente']);
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});
