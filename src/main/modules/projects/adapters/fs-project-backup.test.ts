import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Database } from '../../../platform/db';
import { GitRepo } from '../../../platform/git';
import { BACKUP_CONTENT, BACKUP_MANIFEST } from '../domain/backup';
import type { ProjectsDeps } from '../ports';
import { approveStage } from '../usecases/approve-stage';
import { backUpProject } from '../usecases/back-up-project';
import { createProject } from '../usecases/create-project';
import { listStageHistory } from '../usecases/list-stage-history';
import { restoreBackup } from '../usecases/restore-backup';
import { FsProjectBackup } from './fs-project-backup';
import { GitProjectStore } from './git-project-store';
import { SqliteProjectIndex } from './sqlite-project-index';

// Cada teste abre muitos processos; com a máquina ocupada, os 20 s do padrão já não bastaram.
vi.setConfig({ testTimeout: 60_000 });

let base: string;
let disk: string;
let here: ProjectsDeps;
let databases: Database[];

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'lintel-copia-'));
  disk = join(base, 'disco-externo');
  mkdirSync(disk);
  databases = [];
  here = machine('maquina-a');
});
afterEach(async () => {
  for (const db of databases) db.close();
  await rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

/** Um computador: índice vazio e pasta-raiz própria. */
function machine(name: string): ProjectsDeps {
  const db = openDatabase(':memory:');
  databases.push(db);
  return {
    store: new GitProjectStore(),
    index: new SqliteProjectIndex(db),
    roots: { defaultRoot: () => join(base, name), known: () => [], remember: () => {} },
    clock: { now: () => '2026-12-25T14:30:00.000Z' },
    ids: { newId: () => crypto.randomUUID() },
    backup: new FsProjectBackup(),
    busy: async () => null,
    agentActive: () => false,
  };
}

async function projectWithAudio() {
  const project = await createProject(here, { name: 'Portal do Cliente' });
  const meeting = join(project.dir, 'reunioes', '2026-12-17-1430');
  mkdirSync(meeting);
  writeFileSync(join(meeting, 'sistema.wav'), Buffer.alloc(300_000, 7));
  writeFileSync(join(meeting, 'transcricao.md'), 'Vamos usar PostgreSQL.');
  writeFileSync(join(project.dir, 'ata', 'ata.md'), '# Ata com acentuação');
  await new GitRepo(project.dir).commitAll('ata: escreve');
  await approveStage(here, project.id, 'ata', 'Lúcia');
  return project;
}

/** Caminho → hash de tudo que há na pasta, com as pastas vazias. */
function hashes(dir: string): Record<string, string> {
  const paths = (readdirSync(dir, { recursive: true }) as string[]).sort();
  return Object.fromEntries(
    paths.map((path) => {
      const full = join(dir, path);
      return [path, statSync(full).isDirectory() ? 'pasta' : createHash('sha256').update(readFileSync(full)).digest('hex')];
    }),
  );
}

describe('cópia e restauração', () => {
  it('volta em outra máquina com todos os arquivos iguais, por hash, e as aprovações', async () => {
    const project = await projectWithAudio();
    // Depois do `gc`, `.git/refs` só tem pastas vazias, e sem elas o git não reconhece o repositório.
    await simpleGit(project.dir).raw(['gc', '-q']);
    const original = hashes(project.dir);

    const copy = await backUpProject(here, project.id, disk);
    expect(copy.files).toBe(Object.values(original).filter((h) => h !== 'pasta').length);
    expect(hashes(join(copy.dir, BACKUP_CONTENT))).toEqual(original);

    await rm(project.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    const there = machine('maquina-b');
    // O que veio da cópia, no momento de registrar o projeto.
    let arrived: Record<string, string> = {};
    const { upsert } = there.index;
    there.index.upsert = (row, stages) => {
      if (!Object.keys(arrived).length) arrived = hashes(row.dir);
      return upsert.call(there.index, row, stages);
    };
    const restored = await restoreBackup(there, copy.dir);

    expect(arrived).toEqual(original);
    expect(restored).toMatchObject({ id: project.id, name: 'Portal do Cliente', dir: join(base, 'maquina-b', 'portal-do-cliente') });
    expect(restored.stages.find((s) => s.id === 'ata')?.status).toBe('aprovada');
    expect((await listStageHistory(there, project.id, 'ata'))[0]?.approval).toMatchObject({ version: 1, by: 'Lúcia' });
  });

  it('recusa a perda das referências vazias depois de compactar o Git', async () => {
    const project = await projectWithAudio();
    await simpleGit(project.dir).raw(['gc', '-q']);
    const copy = await backUpProject(here, project.id, disk);
    rmSync(join(copy.dir, BACKUP_CONTENT, '.git', 'refs'), { recursive: true });
    const there = machine('maquina-b');
    await expect(restoreBackup(there, copy.dir)).rejects.toThrow('.git/refs');
    expect(there.index.count()).toBe(0);
    expect(readdirSync(there.roots.defaultRoot())).toEqual([]);
  });

  it('descarta a pasta e mantém o índice antigo se o Git falhar ao abrir', async () => {
    const project = await projectWithAudio();
    const copy = await backUpProject(here, project.id, disk);
    const before = here.index.upsert({ ...project, dir: join(base, 'disco-antigo') });
    rmSync(project.dir, { recursive: true });
    here.store.approvals = async () => {
      throw new Error('Git indisponível');
    };
    await expect(restoreBackup(here, copy.dir)).rejects.toThrow('Git indisponível');
    expect(here.index.get(project.id)).toEqual(before);
    expect(readdirSync(here.roots.defaultRoot())).toEqual([]);
  });

  it('não escreve por cima da cópia anterior', async () => {
    const project = await projectWithAudio();
    const first = await backUpProject(here, project.id, disk);
    const second = await backUpProject(here, project.id, disk);
    expect(second.dir).toBe(`${first.dir} 2`);
    expect(existsSync(join(first.dir, BACKUP_MANIFEST))).toBe(true);
  });

  it('recusa a cópia estragada, diz o arquivo e não deixa resto', async () => {
    const project = await projectWithAudio();
    const copy = await backUpProject(here, project.id, disk);
    const wav = join(copy.dir, BACKUP_CONTENT, 'reunioes', '2026-12-17-1430', 'sistema.wav');
    const bytes = readFileSync(wav);
    bytes[1000] = 8;
    writeFileSync(wav, bytes);

    const there = machine('maquina-b');
    await expect(restoreBackup(there, copy.dir)).rejects.toThrow('reunioes/2026-12-17-1430/sistema.wav');
    expect(readdirSync(join(base, 'maquina-b'))).toEqual([]);
    expect(there.index.count()).toBe(0);
  });

  it('não toca num projeto que ainda está neste computador', async () => {
    const project = await projectWithAudio();
    const copy = await backUpProject(here, project.id, disk);
    const before = hashes(project.dir);
    await expect(restoreBackup(here, copy.dir)).rejects.toThrow('já está neste computador');
    expect(hashes(project.dir)).toEqual(before);
    expect(readdirSync(join(base, 'maquina-a'))).toEqual(['portal-do-cliente']);
  });

  it('recusa pasta que não é cópia, cópia pela metade e ficha que aponta para fora', async () => {
    const project = await projectWithAudio();
    const there = machine('maquina-b');
    await expect(restoreBackup(there, project.dir)).rejects.toThrow('não é uma cópia completa');

    const copy = await backUpProject(here, project.id, disk);
    const manifest = join(copy.dir, BACKUP_MANIFEST);
    writeFileSync(manifest, JSON.stringify({ ...JSON.parse(readFileSync(manifest, 'utf8')), folder: '..' }));
    await expect(restoreBackup(there, copy.dir)).rejects.toThrow('estragado');
  });

  it('não começa dentro do projeto, com o projeto ocupado nem sem espaço', async () => {
    const project = await projectWithAudio();
    await expect(backUpProject(here, project.id, join(project.dir, 'ata'))).rejects.toThrow('fora do projeto');
    await expect(backUpProject({ ...here, busy: async () => 'Há uma reunião gravando.' }, project.id, disk)).rejects.toThrow('gravando');
    here.backup.freeSpace = async () => 10;
    await expect(backUpProject(here, project.id, disk)).rejects.toThrow('Falta espaço');
    expect(readdirSync(disk)).toEqual([]);
  });

  it('copia de novo o que mudou no meio da cópia', async () => {
    const from = join(base, 'origem');
    mkdirSync(from);
    for (let i = 0; i < 40; i++) writeFileSync(join(from, `a${String(i).padStart(2, '0')}.bin`), Buffer.alloc(500_000, i));
    const copying = here.backup.copyTree(from, join(disk, 'copia'));
    // Um arquivo por vez: com o a02 aberto, o a00 e o a01 já foram copiados inteiros.
    await vi.waitFor(() => expect(existsSync(join(disk, 'copia', 'a02.bin'))).toBe(true), { timeout: 15_000, interval: 1 });
    writeFileSync(join(from, 'a00.bin'), 'novo conteúdo');
    rmSync(join(from, 'a01.bin'));
    writeFileSync(join(from, 'b.bin'), 'entrou depois');
    const copy = await copying;
    expect(hashes(join(disk, 'copia'))).toEqual(hashes(from));
    expect(copy.files).toHaveLength(40);
  });
});
