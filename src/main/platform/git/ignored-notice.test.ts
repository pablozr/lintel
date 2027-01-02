import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GitRepo } from './git';
import { IgnoredNotice } from './ignored-notice';

let dir: string;
let git: GitRepo;
let shown: string[];
let notice: IgnoredNotice;
const write = (path: string, text = 'x') => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-ignored-'));
  git = new GitRepo(dir);
  await git.init({ anonymous: true });
  shown = [];
  notice = new IgnoredNotice((text) => shown.push(text));
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

it.each(['reunioes/', 'reunioes/**', '/reunioes/*', '*', 'reunioes/*/*', '*.md'])('com `%s` no .gitignore, avisa uma vez por pasta que o git ignora o que foi salvo', async (pattern) => {
  write('.gitignore', `${pattern}\n`);
  write('reunioes/a/notas.md');
  write('reunioes/b/notas.md');
  await notice.check(git, ['reunioes/a']);
  await notice.check(git, ['reunioes/a']);
  await notice.check(git, ['reunioes/b']);
  expect(shown).toEqual(['Este projeto manda o git ignorar “reunioes/a/notas.md”. Está salvo no disco, mas não entra no histórico.']);
});

it('mostra o nome com acento como ele é', async () => {
  write('.gitignore', 'reuniões/\n');
  write('reuniões/a/notas.md');
  await notice.check(git, ['reuniões/a']);
  expect(shown.join()).toContain('“reuniões/a/notas.md”');
});

it('conta os outros arquivos ignorados, e o áudio não entra na conta', async () => {
  write('.gitignore', '*.wav\n*.part\n');
  for (const file of ['mic.wav', 'importacao.part', 'notas.md', 'meta.yaml', 'captura.json']) write(`reunioes/a/${file}`);
  await notice.check(git, ['reunioes/a']);
  expect(shown).toEqual([]);
  write('.gitignore', 'reunioes/\n');
  await notice.check(git, ['reunioes/a']);
  expect(shown).toEqual(['Este projeto manda o git ignorar “reunioes/a/captura.json” e mais 2. Está salvo no disco, mas não entra no histórico.']);
});

it('não avisa quando não há o que registrar: nada ignorado, arquivo versionado ou arquivo que não existe', async () => {
  write('reunioes/a/notas.md');
  await git.commitAll('base');
  await notice.check(git, ['reunioes/a']);
  write('.gitignore', 'reunioes/\npauta.yaml\n');
  await notice.check(git, ['reunioes/a', 'pauta.yaml']);
  expect(shown).toEqual([]);
  expect((await simpleGit(dir).raw(['ls-files'])).trim()).toBe('reunioes/a/notas.md');
});

it('resolvido o problema, avisa de novo se ele voltar; com outro arquivo ainda ignorado na pasta, não', async () => {
  const ignore = (text: string) => write('.gitignore', text);
  ignore('reunioes/\n');
  write('reunioes/a/notas.md');
  write('reunioes/b/notas.md');
  await notice.check(git, ['reunioes/a']);
  ignore('reunioes/b/\n');
  await notice.check(git, ['reunioes/a']);
  ignore('reunioes/\n');
  await notice.check(git, ['reunioes/a']);
  expect(shown).toHaveLength(1);
  ignore('');
  await notice.check(git, ['reunioes/a']);
  ignore('reunioes/\n');
  await notice.check(git, ['reunioes/a']);
  expect(shown).toHaveLength(2);
});

it('se a consulta ou o aviso falha, quem salvou não recebe erro', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  write('.gitignore', 'reunioes/\n');
  write('reunioes/a/notas.md');
  await new IgnoredNotice(() => {
    throw new Error('sem notificação');
  }).check(git, ['reunioes/a']);
  vi.spyOn(git, 'leftOut').mockRejectedValue(new Error('git preso'));
  await notice.check(git, ['reunioes/a']);
  expect(shown).toEqual([]);
  expect(log).toHaveBeenCalledTimes(2);
});
