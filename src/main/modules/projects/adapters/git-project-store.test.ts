import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Database } from '../../../platform/db';
import { initialStageStatuses, type ProjectMeta } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { createProject } from '../usecases/create-project';
import { listProjects } from '../usecases/list-projects';
import { rebuildIndex } from '../usecases/rebuild-index';
import { GitProjectStore } from './git-project-store';
import { SqliteProjectIndex } from './sqlite-project-index';

let root: string;
let db: Database;
const store = new GitProjectStore();
const meta: ProjectMeta = { id: 'p1', name: 'Portal do Cliente', createdAt: '2026-12-17T10:00:00.000Z', archived: false };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lintel-store-'));
  db = openDatabase(':memory:');
});
afterEach(() => {
  db.close();
  rmSync(root, { recursive: true, force: true });
});

describe('GitProjectStore', () => {
  it('cria a estrutura, o .gitignore do áudio e o commit inicial', async () => {
    const dir = join(root, 'portal');
    await store.create(dir, meta);

    for (const folder of ['reunioes', 'ata', 'requisitos', 'arquitetura', 'roadmap', 'adr'])
      expect(existsSync(join(dir, folder))).toBe(true);
    expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toContain('reunioes/**/*.wav');
    expect(await store.read(dir)).toEqual(meta);

    const log = await simpleGit(dir).log();
    expect(log.all.map((c) => c.message)).toEqual(['projeto: cria "Portal do Cliente"']);
    expect((await simpleGit(dir).status()).isClean()).toBe(true);
  });

  it('não versiona o áudio da reunião', async () => {
    const dir = join(root, 'portal');
    await store.create(dir, meta);
    writeFileSync(join(dir, 'reunioes', 'fala.wav'), 'RIFF');
    writeFileSync(join(dir, 'reunioes', 'transcricao.md'), '# fala');
    await store.saveMeta(dir, { ...meta, name: 'Outro' }, 'projeto: teste');
    const files = (await simpleGit(dir).raw(['ls-files'])).split('\n');
    expect(files).toContain('reunioes/transcricao.md');
    expect(files).not.toContain('reunioes/fala.wav');
  });

  it('volta a pasta da etapa para uma versão antiga num commit novo', async () => {
    const dir = join(root, 'portal');
    await store.create(dir, meta);
    const [initial] = await store.history(dir, 'ata');

    writeFileSync(join(dir, 'ata', 'ata.md'), 'v1');
    await simpleGit(dir).add('-A').commit('ata: v1');
    writeFileSync(join(dir, 'ata', 'ata.md'), 'v2');
    await simpleGit(dir).add('-A').commit('ata: v2');
    const [v2, v1] = await store.history(dir, 'ata');
    expect(v2?.message).toBe('ata: v2');

    await store.restore(dir, 'ata', v1!.hash, 'ata: volta para v1');
    expect(readFileSync(join(dir, 'ata', 'ata.md'), 'utf8')).toBe('v1');

    await store.restore(dir, 'ata', initial!.hash, 'ata: volta para o início');
    expect(existsSync(join(dir, 'ata', 'ata.md'))).toBe(false);
    expect((await store.history(dir, 'ata')).map((v) => v.message)).toEqual([
      'ata: volta para o início',
      'ata: volta para v1',
      'ata: v2',
      'ata: v1',
      'projeto: cria "Portal do Cliente"',
    ]);
  });

  it('lista os .md da pasta da etapa, com as subpastas', async () => {
    const dir = join(root, 'portal');
    await store.create(dir, meta);
    mkdirSync(join(dir, 'reunioes', '2026-12-17-1430'));
    writeFileSync(join(dir, 'reunioes', '2026-12-17-1430', 'notas.md'), '# Notas');
    writeFileSync(join(dir, 'reunioes', '2026-12-17-1430', 'mic.wav'), 'RIFF');
    writeFileSync(join(dir, 'reunioes', 'eco.md'), 'eco');
    expect(await store.documents(dir, 'reunioes')).toEqual([
      { path: '2026-12-17-1430/notas.md', content: '# Notas' },
      { path: 'eco.md', content: 'eco' },
    ]);
    expect(await store.documents(dir, 'nao-existe')).toEqual([]);
  });

  it('lê null de uma pasta que não é projeto', async () => {
    expect(await store.read(root)).toBeNull();
  });
});

describe('índice SQLite com as pastas', () => {
  it('reconstrói a lista quando o banco é apagado', async () => {
    const deps: ProjectsDeps = {
      store,
      index: new SqliteProjectIndex(db),
      roots: { defaultRoot: () => root, known: () => [], remember: () => {} },
      clock: { now: () => new Date().toISOString() },
      ids: { newId: () => crypto.randomUUID() },
    };
    await createProject(deps, { name: 'Alfa' });
    await createProject(deps, { name: 'Beta' });
    const before = listProjects(deps);
    expect(before[0]?.stages.every((s) => s.status === 'nao-iniciada')).toBe(true);

    db.close();
    db = openDatabase(':memory:');
    deps.index = new SqliteProjectIndex(db);
    expect(listProjects(deps)).toEqual([]);
    expect(await rebuildIndex(deps)).toBe(2);
    expect(listProjects(deps)).toEqual(before);
  });

  it('guarda o estado das etapas', () => {
    const index = new SqliteProjectIndex(db);
    index.upsert({ ...meta, dir: 'C:/x' });
    db.prepare("UPDATE stages SET status = 'aprovada' WHERE stage = 'ata'").run();
    expect(index.get('p1')?.stages).toEqual({ ...initialStageStatuses(), ata: 'aprovada' });
  });
});
