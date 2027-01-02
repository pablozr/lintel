import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HookRefusal, readableText } from '../errors';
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

  // A linha de comando do Windows para em 32.767 caracteres.
  it.each(['pelos arquivos', 'pela pasta'])('faz commit de centenas de caminhos longos, %s, e deixa o resto preparado', async (how) => {
    const git = new GitRepo(dir);
    await git.init();
    writeFileSync(join(dir, 'base.md'), 'base');
    await git.commitAll('base');
    mkdirSync(join(dir, 'modelo'));
    const paths = Array.from({ length: 400 }, (_, i) => `modelo/${String(i).padStart(3, '0')} ${'[çã]'.repeat(25)}.md`);
    for (const path of paths) writeFileSync(join(dir, path), path);
    writeFileSync(join(dir, 'fora.md'), 'preparado por outro');
    await simpleGit(dir).raw(['add', '-A']);
    expect(paths.join(' ').length).toBeGreaterThan(40_000);

    const asked = how === 'pela pasta' ? ['modelo'] : [...paths, 'nao-existe.md'];
    expect(await git.commitStaged('muitos', asked)).toBeTruthy();
    expect((await git.listFiles(['modelo'])).length).toBe(400);
    expect((await simpleGit(dir).raw(['diff', '--cached', '--name-only'])).trim()).toBe('fora.md');
    expect((await git.log()).map((c) => c.message)).toEqual(['muitos', 'base']);
    expect(await git.commitStaged('de novo', asked)).toBeNull();
    expect((await simpleGit(dir).status()).not_added).toEqual([]);
  }, 120_000);

  it('o commit por caminhos leva o caminho ao pé da letra', async () => {
    const git = new GitRepo(dir);
    await git.init();
    writeFileSync(join(dir, 'base.md'), 'base');
    await git.commitAll('base');
    for (const name of ['a[1].md', 'a1.md']) writeFileSync(join(dir, name), name);
    await simpleGit(dir).raw(['add', '-A']);
    // Passada ao pé da letra para o `diff`; se o commit a lesse como padrão, levaria também o `a1.md`.
    await git.commitStaged('só um', [':(literal)a[1].md']);
    expect(await git.listFiles(['.'])).toEqual(['a1.md', 'a[1].md', 'base.md']);
    expect((await simpleGit(dir).raw(['diff', '--cached', '--name-only'])).trim()).toBe('a1.md');
  });

  const names = (out: string) => out.split('\0').filter(Boolean).sort();
  const staged = async () => names(await simpleGit(dir).raw(['diff', '--cached', '--name-only', '--no-renames', '-z']));
  const inCommit = async (ref = 'HEAD') => names(await simpleGit(dir).raw(['show', '--format=', '--name-only', '--no-renames', '-z', ref]));

  it('commit por pasta com nomes hostis: cria, muda, apaga e renomeia só o que é dela', async () => {
    const hostile = [
      ' com espaço.md', 'ação.md', 'ac\u0327a\u0303o-nfd.md', '日本 🎉.md', "D'Ávila.md", '\u201caspas\u201d.md', 'a[1].md', 'a1.md', '[!a].md', '{x,y}.md',
      '!nao.md', '#nota.md', '%41.md', '$HOME.md', '`x`.md', '--amend', '(literal)a.md', '@{u}', 'HEAD',
    ];
    const git = new GitRepo(dir);
    await git.init();
    for (const folder of ['dentro', 'fora']) {
      for (const kind of ['muda', 'some', 'cria']) mkdirSync(join(dir, folder, kind), { recursive: true });
      for (const name of hostile) for (const kind of ['muda', 'some']) writeFileSync(join(dir, folder, kind, name), folder + kind + name);
      writeFileSync(join(dir, folder, 'sai de casa.md'), folder);
      writeFileSync(join(dir, folder, 'nome velho.md'), `troca de nome em ${folder}`);
    }
    await git.commitAll('base');
    for (const folder of ['dentro', 'fora'])
      for (const name of hostile) {
        writeFileSync(join(dir, folder, 'muda', name), 'novo');
        writeFileSync(join(dir, folder, 'cria', name), 'criado');
        rmSync(join(dir, folder, 'some', name));
      }
    for (const folder of ['dentro', 'fora']) renameSync(join(dir, folder, 'nome velho.md'), join(dir, folder, 'nome novo.md'));
    renameSync(join(dir, 'dentro', 'sai de casa.md'), join(dir, 'fora', 'veio de dentro.md'));
    renameSync(join(dir, 'fora', 'sai de casa.md'), join(dir, 'dentro', 'veio de fora.md'));
    await simpleGit(dir).raw(['add', '-A']);

    expect(await git.commitStaged('m', ['dentro'])).toBeTruthy();
    const expected = (folder: string, came: string) =>
      [`${folder}/nome velho.md`, `${folder}/nome novo.md`, `${folder}/sai de casa.md`, `${folder}/${came}`, ...hostile.flatMap((name) => ['muda', 'some', 'cria'].map((kind) => `${folder}/${kind}/${name}`))].sort();
    expect(await inCommit()).toEqual(expected('dentro', 'veio de fora.md'));
    expect(await staged()).toEqual(expected('fora', 'veio de dentro.md'));
  }, 60_000);

  it('hook que recusa não perde o stage nem deixa a lista na pasta temporária, mesmo com nome estranho', async () => {
    const git = new GitRepo(dir);
    await git.init();
    writeFileSync(join(dir, 'base.md'), 'base');
    await git.commitAll('base');
    for (const name of ['a b.md', 'fora.md']) writeFileSync(join(dir, name), name);
    await simpleGit(dir).raw(['add', '-A']);
    const hooks = join(dir, '.git', 'hooks');
    mkdirSync(hooks, { recursive: true });
    writeFileSync(join(hooks, 'pre-commit'), '#!/bin/sh\necho recusado >&2\nexit 1\n', { mode: 0o755 });
    const temp = mkdtempSync(join(tmpdir(), 'lintel-temp %41 ç [x] '));
    for (const key of ['TEMP', 'TMP', 'TMPDIR']) vi.stubEnv(key, temp);
    try {
      await expect(git.commitStaged('m', ['a b.md'])).rejects.toThrow('recusado');
      expect(await staged()).toEqual(['a b.md', 'fora.md']);
      rmSync(join(hooks, 'pre-commit'));
      expect(await git.commitStaged('m', ['a b.md'])).toBeTruthy();
      expect(await staged()).toEqual(['fora.md']);
      expect(readdirSync(temp)).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
      rmSync(temp, { recursive: true, force: true });
    }
  });

  it('commits ao mesmo tempo não levam o arquivo um do outro, e o que falhou continua preparado', async () => {
    const git = new GitRepo(dir);
    await git.init();
    writeFileSync(join(dir, 'base.md'), 'base');
    await git.commitAll('base');
    const files = ['p0.md', 'p1.md', 'p2.md', 'p3.md'];
    for (const file of files) writeFileSync(join(dir, file), file);
    await simpleGit(dir).raw(['add', '-A']);
    await Promise.allSettled(files.map((file) => new GitRepo(dir).commitStaged(file, [file])));
    for (const file of await staged()) await git.commitStaged(file, [file]);
    const log = (await git.log()).filter((commit) => commit.message !== 'base');
    expect(log.map((commit) => commit.message).sort()).toEqual(files);
    for (const commit of log) expect(await inCommit(commit.hash)).toEqual([commit.message]);
    expect(await staged()).toEqual([]);
  });

  it.each(['--object-format=sha1', '--object-format=sha256'])('%s: o stage volta ao que era, e o anunciado com `add -N` continua só anunciado', async (format) => {
    const raw = (...args: string[]) => simpleGit(dir).raw(args);
    await raw('init', '-q', '--initial-branch=main', format);
    const git = new GitRepo(dir);
    for (const [name, text] of [['vazio.md', ''], ['preparado.md', 'a'], ['à mão.md', 'rascunho']] as const) writeFileSync(join(dir, name), text);
    await raw('add', 'vazio.md', 'preparado.md');
    await raw('add', '-N', 'à mão.md');
    writeFileSync(join(dir, 'novo.md'), 'novo');
    const status = await raw('status', '--porcelain');
    const before = await git.staged(['.']);

    await git.stage(['.']);
    await git.restoreStaged(['.'], before);
    expect(await raw('status', '--porcelain')).toBe(status);
    expect(names(await raw('diff', '--cached', '--name-only', '-z'))).toEqual(['preparado.md', 'vazio.md']);
  });

  it.each(['--object-format=sha1', '--object-format=sha256'])('%s: a primeira versão se compara com a árvore vazia', async (format) => {
    await simpleGit(dir).raw('init', '-q', '--initial-branch=main', format);
    const git = new GitRepo(dir);
    writeFileSync(join(dir, 'a.md'), 'primeira\n');
    await git.commitAll('a');
    expect(await git.diff(null, 'HEAD', ['a.md'])).toContain('+primeira');
  });

  describe('commit que sai com 1', () => {
    const prepare = async () => {
      const git = new GitRepo(dir);
      await git.init({ anonymous: true });
      writeFileSync(join(dir, 'a.md'), 'a');
      await git.stage(['a.md']);
      return git;
    };
    const refusal = (git: GitRepo) => git.commitStaged('a', ['a.md']).then(() => null, (error: unknown) => error);

    it('sem permissão em .git/objects: a culpa não vai para um hook', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const git = await prepare();
      const objects = join(dir, '.git/objects');
      const windows = process.platform === 'win32';
      if (windows) execFileSync('icacls', [objects, '/deny', '*S-1-1-0:(WD,AD)']);
      else chmodSync(objects, 0o555);
      try {
        const error = await refusal(git);
        expect(error).toBeInstanceOf(Error);
        expect(error).not.toBeInstanceOf(HookRefusal);
        expect(readableText(error)).toMatch(/^Outro programa está usando um arquivo, ou falta permissão/);
      } finally {
        if (windows) execFileSync('icacls', [objects, '/remove:d', '*S-1-1-0']);
        else chmodSync(objects, 0o755);
      }
    });

    it('o hook que cita o mesmo erro do git no meio do texto continua com o texto dele', async () => {
      const git = await prepare();
      mkdirSync(join(dir, '.git/hooks'), { recursive: true });
      const script = '#!/bin/sh\necho "error: insufficient permission for adding an object to repository database x" >&2\necho "error: Error building trees" >&2\necho "rode o lint" >&2\nexit 1\n';
      writeFileSync(join(dir, '.git/hooks/pre-commit'), script, { mode: 0o755 });
      const error = await refusal(git);
      expect(error).toBeInstanceOf(HookRefusal);
      expect(readableText(error)).toContain('rode o lint');
    });
  });

  it('ver o que mudou não regrava o índice: a pessoa pode estar usando o git na mesma hora', async () => {
    const git = new GitRepo(dir);
    await git.init();
    writeFileSync(join(dir, 'a.md'), 'a');
    await git.commitAll('a');
    const index = () => readFileSync(join(dir, '.git/index'));
    const old = new Date(Date.now() - 60_000);
    for (const look of [() => git.hasChanges(['a.md']), () => git.changes()]) {
      // Mesmo conteúdo com outra data: é o que faz o `git status` querer atualizar o índice.
      old.setSeconds(old.getSeconds() - 5);
      utimesSync(join(dir, 'a.md'), old, old);
      const before = index();
      expect(await look()).toSatisfy((found) => found === false || (Array.isArray(found) && !found.length));
      expect(index().equals(before)).toBe(true);
    }
  });

  it('num projeto dentro de outro repositório, o anunciado volta mesmo ignorado e com nome que parece padrão', async () => {
    const raw = (...args: string[]) => simpleGit(dir).raw(args);
    await raw('init', '-q');
    mkdirSync(join(dir, 'sub'));
    writeFileSync(join(dir, '.gitignore'), '*.log\n');
    for (const name of ['[ab].md', 'a.md', 'x.log']) writeFileSync(join(dir, 'sub', name), name);
    await raw('add', '-N', '-f', '--', ':(literal)sub/[ab].md', 'sub/x.log');
    const status = await raw('status', '--porcelain');
    const git = new GitRepo(join(dir, 'sub'));
    const before = await git.staged(['.']);
    await git.stage(['.']);
    await git.restoreStaged(['.'], before);
    expect(await raw('status', '--porcelain')).toBe(status);
  });

  it('o anunciado que já foi apagado do disco continua só anunciado, e o arquivo vazio preparado, preparado', async () => {
    const raw = (...args: string[]) => simpleGit(dir).raw(args);
    await raw('init', '-q');
    const git = new GitRepo(dir);
    for (const name of ['no commit.md', 'base.md']) writeFileSync(join(dir, name), '');
    await git.commitAll('base');
    mkdirSync(join(dir, 'fundo'));
    for (const name of ['fundo/[ab].md', 'fundo/vazio.md', 'base.md']) writeFileSync(join(dir, name), name === 'base.md' ? 'x' : '');
    await raw('add', 'fundo/vazio.md');
    await raw('rm', '-q', '--cached', 'base.md');
    await raw('add', '-N', '--', ':(literal)fundo/[ab].md', 'base.md');
    rmSync(join(dir, 'fundo'), { recursive: true });
    const seen = () => Promise.all([raw('status', '--porcelain'), raw('diff', '--cached', '--name-status')]);
    const before = await git.staged(['.']);
    const state = await seen();
    expect(state[0]).toContain(' D "fundo/[ab].md"'.replaceAll('"', ''));

    await git.stage(['.']);
    await git.restoreStaged(['.'], before);
    expect(await seen()).toEqual(state);
  });

  it.each(['cherry-pick', 'revert'] as const)('vê o %s pela metade num repositório reftable', async (name) => {
    const raw = (...args: string[]) => simpleGit(dir).raw(args);
    // O formato é do git 2.45: num mais antigo, não há repositório assim para abrir.
    if (!(await raw('init', '-q', '--initial-branch=main', '--ref-format=reftable').then(() => true, () => false))) return;
    const git = new GitRepo(dir);
    for (const text of ['1', '2', '3']) {
      writeFileSync(join(dir, 'a.md'), text);
      await git.commitAll(text);
    }
    expect(await git.underway()).toBeNull();
    await raw(name, 'HEAD~1').catch(() => '');
    expect(await git.underway()).toBe(name);
    await raw(name, '--abort');
    expect(await git.underway()).toBeNull();
  });

  it('acha o git do sistema', async () => {
    expect(await gitVersion()).toMatch(/^\d+\.\d+/);
  });
});
