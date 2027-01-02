import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stagePaths } from '../../../../shared/stage-paths';
import { GitRepo } from '../../../platform/git';
import { FsArtifactFiles } from '../adapters/fs-artifact-files';
import { GitArtifactCommits } from '../adapters/git-artifact-commits';
import { POSITIONS_FILE, readPositions, toPositions } from '../domain/positions';
import { loadArchitecture } from './load-architecture';
import { saveDiagramPositions } from './save-diagram-positions';

const quiet = { check: async () => undefined };

const MMD = 'flowchart LR\n  a["A"]:::service\n  b["B"]:::db\n  a --> b\n';
const moved = { LR: { a: { x: 40, y: 80 } }, TB: {} };

describe('saveDiagramPositions com git de verdade', () => {
  let dir: string;
  let git: GitRepo;
  let active = false;
  const files = new FsArtifactFiles();
  const deps = {
    files,
    commits: new GitArtifactCommits(quiet),
    stages: { dir: async () => dir, stage: async () => ({ dir, projectName: 'P', versions: [] }) },
    agentActive: () => active,
  };

  beforeEach(async () => {
    active = false;
    dir = await mkdtemp(join(tmpdir(), 'lintel-posicoes-'));
    git = new GitRepo(dir);
    await git.init();
    await mkdir(join(dir, 'arquitetura'));
    await writeFile(join(dir, 'arquitetura', 'diagrama.mmd'), MMD);
    await git.commitAll('arquitetura: exemplo');
    await git.tag('arquitetura-aprovado-v1', 'Revisora');
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('mover não muda versão nem aprovação da Arquitetura, e o .mmd fica igual', async () => {
    const paths = stagePaths('arquitetura');
    const versions = await git.log(...paths);
    const approved = await git.lastCommit(...paths);

    await saveDiagramPositions(deps, 'p', moved, false);
    expect(await git.hasChanges(paths)).toBe(false);
    expect((await git.log()).length).toBe(1);

    await saveDiagramPositions(deps, 'p', moved, true);
    expect((await git.log()).length).toBe(2);
    expect(await git.log(...paths)).toEqual(versions);
    expect(await git.lastCommit(...paths)).toBe(approved);
    expect(await git.commitsSince(approved!, paths)).toBe(0);
    expect(await readFile(join(dir, 'arquitetura', 'diagrama.mmd'), 'utf8')).toBe(MMD);
    expect((await loadArchitecture({ files }, dir)).positions).toEqual(moved);

    // Sair de novo sem mexer não cria commit.
    await saveDiagramPositions(deps, 'p', moved, true);
    expect((await git.log()).length).toBe(2);
  });

  it('commit que falha diz o que ficou salvo, sem o erro cru do git nem apagar o lock', async () => {
    const lock = join(dir, '.git', 'index.lock');
    await writeFile(lock, '');
    const error = await saveDiagramPositions(deps, 'p', moved, true).then(() => null, (e: Error) => e);
    expect(error?.message).toContain(`salvo em ${POSITIONS_FILE}`);
    expect(error?.message).toContain('commit');
    expect(error?.message).toContain('index.lock');
    expect(error?.message).not.toMatch(/fatal|Unable to create/);
    expect(await readFile(lock, 'utf8')).toBe('');
    expect(await files.read(dir, POSITIONS_FILE)).not.toBeNull();
    expect((await git.log()).length).toBe(1);
  });

  it('com as posições versionadas e depois ignoradas, o aviso diz que é o .gitignore', async () => {
    await saveDiagramPositions(deps, 'p', moved, true);
    await writeFile(join(dir, '.gitignore'), 'diagrama/\n');
    const other = { LR: { a: { x: 1, y: 2 } }, TB: {} };
    await expect(saveDiagramPositions(deps, 'p', other, true)).rejects.toThrow(/salvo em .*Este projeto manda o git ignorar/);
  });

  it('um index.lock que some logo não atrapalha o commit', async () => {
    let tries = 0;
    const commits = new GitArtifactCommits(quiet);
    const lock = join(dir, '.git', 'index.lock');
    await writeFile(lock, '');
    const flaky = {
      ...deps,
      commits: Object.assign(Object.create(commits) as GitArtifactCommits, {
        commit: async (...args: Parameters<GitArtifactCommits['commit']>) => {
          // Outro programa solta o lock entre a primeira tentativa e a segunda.
          if (++tries === 2) await rm(lock);
          return commits.commit(...args);
        },
      }),
    };
    await saveDiagramPositions(flaky, 'p', moved, true);
    expect(tries).toBe(2);
    expect((await git.log()).length).toBe(2);
  });

  it.each([
    ["fatal: Unable to create 'C:/p/.git/index.lock': File exists.", 3],
    ['error: pre-commit hook failed', 1],
  ])('tenta de novo só quando o git está ocupado: %s', async (message, expected) => {
    let tries = 0;
    const commits = { commit: async () => (tries++, Promise.reject(new Error(message))) };
    await expect(saveDiagramPositions({ ...deps, commits: commits as never }, 'p', moved, true)).rejects.toThrow(/salvo em .*commit/);
    expect(tries).toBe(expected);
  });

  it('com o agente trabalhando, não grava nem faz commit', async () => {
    active = true;
    await expect(saveDiagramPositions(deps, 'p', moved, false)).rejects.toThrow('agente');
    expect(await files.read(dir, POSITIONS_FILE)).toBeNull();
  });

  it('arquivo estragado vira aviso, desenho automático e não é sobrescrito', async () => {
    await files.write(dir, POSITIONS_FILE, '{ "versao": 1, "LR":');
    const view = await loadArchitecture({ files }, dir);
    expect(view.positions).toEqual({ LR: {}, TB: {} });
    expect(view.positionsProblem).toContain(POSITIONS_FILE);
    await expect(saveDiagramPositions(deps, 'p', moved, true)).rejects.toThrow(POSITIONS_FILE);
    expect(await files.read(dir, POSITIONS_FILE)).toBe('{ "versao": 1, "LR":');
  });

  it('falha de leitura bloqueia mover, em vez de valer como arquivo vazio', async () => {
    // Uma pasta no lugar do arquivo: existe, mas não dá para ler.
    await mkdir(join(dir, POSITIONS_FILE), { recursive: true });
    expect((await loadArchitecture({ files }, dir)).positionsProblem).toContain('Não deu para ler');
    await expect(saveDiagramPositions(deps, 'p', moved, false)).rejects.toThrow('Não deu para ler');
  });

  it('não lê nem grava por um link que sai do projeto', async () => {
    const outside = await mkdtemp(join(tmpdir(), 'lintel-fora-'));
    try {
      await symlink(outside, join(dir, 'diagrama'), 'junction');
      await expect(saveDiagramPositions(deps, 'p', moved, true)).rejects.toThrow('link');
      expect(await readdir(outside)).toEqual([]);
      await writeFile(join(outside, 'posicoes.json'), '{"versao":1,"LR":{},"TB":{}}');
      expect((await loadArchitecture({ files }, dir)).positionsProblem).toContain('link');
    } finally {
      await rm(outside, { recursive: true, force: true });
    }
  });

  it('guarda qualquer id que o diagrama aceita', async () => {
    const LR = { constructor: { x: 1, y: 2 }, [`servico_${'a'.repeat(110)}`]: { x: 3, y: 4 } };
    await saveDiagramPositions(deps, 'p', toPositions({ LR, TB: {} }), false);
    expect((await loadArchitecture({ files }, dir)).positions.LR).toEqual(LR);
  });

  it('recusa números fora do limite, campos a mais e versão desconhecida', () => {
    for (const source of [
      '{"versao":1,"LR":{"a":{"x":1e9,"y":0}},"TB":{}}',
      '{"versao":1,"LR":{"a":{"x":1,"y":0,"z":1}},"TB":{}}',
      '{"versao":2,"LR":{},"TB":{}}',
    ])
      expect(readPositions(source).problem).not.toBeNull();
    expect(readPositions(null)).toEqual({ positions: { LR: {}, TB: {} }, problem: null });
  });
});
