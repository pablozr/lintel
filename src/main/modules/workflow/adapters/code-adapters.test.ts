import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GitCodeSource } from './git-code-source';
import { TempCodeWorkspace } from './temp-code-workspace';

let base: string;
let repo: string;
const source = new GitCodeSource();

const git = (...args: string[]) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
const put = (path: string, content: string) => {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), content);
};

/** O hash de tudo o que há na pasta, com o `.git`: prova que nada foi escrito. */
function digest(dir: string): string {
  const hash = createHash('sha256');
  const walk = (folder: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(folder, entry.name);
      hash.update(path);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) hash.update(readFileSync(path)).update(String(statSync(path).mtimeMs));
    }
  };
  walk(dir);
  return hash.digest('hex');
}

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'lintel-code-'));
  repo = join(base, 'loja');
  mkdirSync(repo);
  git('init', '-q', '--initial-branch=main');
  git('config', 'user.name', 'Teste');
  git('config', 'user.email', 'teste@localhost');
});

afterEach(async () => {
  await rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe('leitura do repositório ligado', () => {
  // `.git` hostil (ADR-0049): índice esparso, objeto de pasta ausente e um remoto "prometido" fazem o
  // `ls-files` tentar baixar o que falta, pelo programa que a configuração do repositório mandar.
  it.each([
    ['ssh com core.sshCommand', 'ssh://exemplo.invalid/x.git'],
    ['ext::', 'ext::sh -c echo% rodou% >% ../marca'],
  ])('não baixa objeto ausente nem roda programa do repositório: %s', async (_, url) => {
    put('dir/a.ts', 'a\n');
    put('dir/b.ts', 'b\n');
    put('raiz.ts', 'r\n');
    git('add', '-A');
    git('commit', '-qm', 'base');
    git('sparse-checkout', 'init', '--cone', '--sparse-index');
    git('sparse-checkout', 'set', '--sparse-index');
    const tree = git('rev-parse', 'HEAD:dir').trim();
    await rm(join(repo, '.git', 'objects', tree.slice(0, 2), tree.slice(2)), { force: true });
    for (const [key, value] of [
      ['core.repositoryformatversion', '1'],
      ['extensions.partialClone', 'origin'],
      ['remote.origin.url', url],
      ['remote.origin.promisor', 'true'],
      ['remote.origin.partialclonefilter', 'blob:none'],
      ['core.sshCommand', "sh -c 'echo rodou > ../marca; exit 1' --"],
      ['protocol.allow', 'always'],
      ['protocol.ssh.allow', 'always'],
      ['protocol.ext.allow', 'always'],
    ])
      git('config', key!, value!);

    await source.root(repo);
    await expect(source.read(repo)).rejects.toThrow('O git não conseguiu listar');
    expect(existsSync(join(base, 'marca'))).toBe(false);
  });

  it('lê só o rastreado, na versão da pasta, sem escrever nem rodar nada do repositório', async () => {
    put('src/app.ts', 'antigo\n');
    put('src/ação nova.ts', 'x\n');
    put('.env', 'SENHA=1\n');
    git('add', '-A');
    git('commit', '-qm', 'base');
    put('src/app.ts', 'atual\n');
    put('nao-rastreado.ts', 'x\n');
    // Um fsmonitor do repositório rodaria dentro de um `git ls-files` sem proteção.
    const marker = join(base, 'rodou').replaceAll('\\', '/');
    put('monitor.sh', `#!/bin/sh\ntouch "${marker}"\n`);
    git('config', 'core.fsmonitor', './monitor.sh');
    const before = digest(repo);

    const result = await source.read(repo);

    expect(result.files.map((f) => [f.path, f.content])).toEqual([
      ['src/app.ts', 'atual\n'],
      ['src/ação nova.ts', 'x\n'],
    ]);
    expect(result.excluded).toEqual([{ path: '.env', reason: 'segredo' }]);
    expect(existsSync(join(base, 'rodou'))).toBe(false);
    expect(digest(repo)).toBe(before);
  });

  it('não segue uma pasta trocada por junção para fora do repositório', async () => {
    put('docs/nota.md', 'dentro\n');
    git('add', '-A');
    const outside = join(base, 'fora');
    mkdirSync(outside);
    writeFileSync(join(outside, 'nota.md'), 'conteúdo de fora\n');
    await rm(join(repo, 'docs'), { recursive: true });
    symlinkSync(outside, join(repo, 'docs'), 'junction');

    const result = await source.read(repo);

    expect(result.files).toEqual([]);
    expect(result.excluded).toEqual([{ path: 'docs/nota.md', reason: 'link' }]);
  });

  it('não abre o link simbólico que o git rastreia', async () => {
    put('alvo.txt', 'x\n');
    const blob = execFileSync('git', ['-C', repo, 'hash-object', '-w', '--stdin'], { input: '../../fora', encoding: 'utf8' }).trim();
    git('update-index', '--add', '--cacheinfo', `120000,${blob},atalho`);
    expect((await source.read(repo)).excluded).toEqual([{ path: 'atalho', reason: 'link' }]);
  });

  it('recusa o que não é a raiz de um repositório git e o que sumiu', async () => {
    const plain = join(base, 'comum');
    mkdirSync(plain);
    mkdirSync(join(repo, 'sub'));
    await expect(source.root(plain)).rejects.toThrow('não é um repositório git');
    await expect(source.root(join(repo, 'sub'))).rejects.toThrow('a raiz do repositório');
    await expect(source.root(join(base, 'sumiu'))).rejects.toThrow('não existe mais');
    await expect(source.read(join(base, 'sumiu'))).rejects.toThrow('não existe mais');
    expect(await source.root(repo)).toBeTruthy();
  });
});

describe('pasta temporária do código', () => {
  it('monta a pasta com git próprio e apaga', async () => {
    const workspace = new TempCodeWorkspace(join(base, 'copias'));
    const dir = await workspace.create('run-1', [{ path: 'codigo/src/app.ts', content: 'x\n' }]);
    expect(readFileSync(join(dir, 'codigo/src/app.ts'), 'utf8')).toBe('x\n');
    expect(existsSync(join(dir, '.git'))).toBe(true);
    await workspace.remove('run-1');
    expect(existsSync(dir)).toBe(false);
    await workspace.create('run-2', []);
    await workspace.removeAll();
    expect(existsSync(join(base, 'copias'))).toBe(false);
  });
});
