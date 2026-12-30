import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GitCodeSource } from './git-code-source';

// A troca acontece no meio da leitura: o teste a dispara de dentro das chamadas de arquivo.
const hooks = vi.hoisted(() => ({ lstat: undefined, realpath: undefined, open: undefined }) as Record<'lstat' | 'realpath' | 'open', ((path: string) => void) | undefined>);
vi.mock('node:fs/promises', async (original) => {
  const fs = await original<typeof import('node:fs/promises')>();
  return {
    ...fs,
    lstat: async (path: string, options?: object) => {
      const info = await fs.lstat(path, options);
      hooks.lstat?.(path);
      return info;
    },
    realpath: async (path: string) => {
      const real = await fs.realpath(path);
      hooks.realpath?.(path);
      return real;
    },
    open: async (path: string, flags: string) => {
      hooks.open?.(path);
      return fs.open(path, flags);
    },
  };
});

let base: string;
let repo: string;
let outside: string;
const source = new GitCodeSource();
const git = (...args: string[]) => execFileSync('git', ['-C', repo, ...args]);

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'lintel-corrida-'));
  repo = join(base, 'loja');
  outside = join(base, 'fora');
  mkdirSync(join(repo, 'dir'), { recursive: true });
  mkdirSync(outside);
  writeFileSync(join(repo, 'dir', 'a.ts'), 'dentro\n');
  writeFileSync(join(repo, 'z.ts'), 'z\n');
  writeFileSync(join(outside, 'a.ts'), 'de fora do repositório\n');
  git('init', '-q');
  git('add', '-A');
});

afterEach(async () => {
  hooks.lstat = hooks.realpath = hooks.open = undefined;
  await rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

/** Põe uma junção para fora no lugar de `dir`; a função devolvida desfaz. */
function swap(): () => void {
  renameSync(join(repo, 'dir'), join(base, 'guardada'));
  symlinkSync(outside, join(repo, 'dir'), 'junction');
  return () => {
    rmSync(join(repo, 'dir'), { recursive: true, force: true });
    renameSync(join(base, 'guardada'), join(repo, 'dir'));
  };
}

const once = (name: keyof typeof hooks, suffix: string, run: () => void) => {
  hooks[name] = (path) => {
    if (!path.endsWith(suffix)) return;
    hooks[name] = undefined;
    run();
  };
};

describe('troca no meio da leitura do repositório ligado', () => {
  it('junção posta depois de conferir o caminho não leva conteúdo de fora', async () => {
    once('realpath', 'a.ts', () => {
      try {
        swap();
      } catch {
        // O Windows não deixa renomear a pasta de um arquivo aberto: ali a troca nem acontece.
      }
    });

    const { files } = await source.read(repo);

    expect(files.map((file) => file.content).join('')).not.toContain('de fora');
  });

  it('junção que entra antes de abrir e sai antes da conferência deixa o arquivo de fora', async () => {
    let restore: (() => void) | undefined;
    once('open', 'a.ts', () => {
      restore = swap();
      once('lstat', 'a.ts', () => restore!());
      once('realpath', 'a.ts', () => undefined);
    });

    const { files } = await source.read(repo);

    expect(files.map((file) => file.content).join('')).not.toContain('de fora');
  });

  it.each(['EBUSY', 'EPERM', 'EACCES'])('arquivo preso (%s) fica de fora sozinho, na lista', async (code) => {
    once('open', 'z.ts', () => {
      throw Object.assign(new Error('preso'), { code });
    });

    const { files, excluded } = await source.read(repo);

    expect(files.map((file) => file.path)).toEqual(['dir/a.ts']);
    expect(excluded).toContainEqual({ path: 'z.ts', reason: 'preso' });
  });

  it('arquivo que some não derruba a leitura: vira "ausente"', async () => {
    once('realpath', 'a.ts', () => rmSync(join(repo, 'dir', 'a.ts')));
    once('open', 'z.ts', () => rmSync(join(repo, 'z.ts')));

    const { excluded } = await source.read(repo);

    expect(excluded).toContainEqual({ path: 'z.ts', reason: 'ausente' });
  });
});
