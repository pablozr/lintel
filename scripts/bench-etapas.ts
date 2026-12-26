import { Injector, runInInjectionContext } from '@angular/core';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { GitProjectStore } from '../src/main/modules/projects/adapters/git-project-store';
import { SqliteProjectIndex } from '../src/main/modules/projects/adapters/sqlite-project-index';
import type { ProjectsDeps } from '../src/main/modules/projects/ports';
import { listProjects } from '../src/main/modules/projects/usecases/list-projects';
import { openProject } from '../src/main/modules/projects/usecases/open-project';
import { openDatabase } from '../src/main/platform/db';
import { LINTEL_API } from '../src/renderer/app/core/api';
import { Workspace } from '../src/renderer/app/core/workspace';
import { STAGES } from '../src/shared/contracts';
import { stagePaths } from '../src/shared/stage-paths';

// Cronometra a seleção no signal, sem DOM nem transporte IPC, e o fim da releitura.
async function main() {
  const root = mkdtempSync(join(tmpdir(), 'lintel-etapas-'));
  const db = openDatabase(join(root, 'index.sqlite'));
  try {
    const dir = join(root, 'projeto');
    const meta = { id: 'p', name: 'Portal', archived: false, createdAt: new Date().toISOString() };
    const store = new GitProjectStore();
    const index = new SqliteProjectIndex(db);
    await store.create(dir, meta);
    index.upsert({ ...meta, dir });
    let lag = 0;
    const read = async (id: string) => {
      if (lag) await delay(lag);
      return openProject({ store, index } as ProjectsDeps, id);
    };
    let background: ReturnType<typeof read> | undefined;
    let dropped = 0;
    const open = (id: string) => {
      if (process.argv.includes('--sem-resposta') && lag) {
        dropped++;
        return new Promise<never>(() => {});
      }
      return (background = read(id));
    };
    const injector = Injector.create({ providers: [{ provide: LINTEL_API, useValue: { projects: { open } } }] });
    const ws = runInInjectionContext(injector, () => new Workspace());
    async function measure(label: string) {
      ws.show({ kind: 'inicio' });
      ws.projects.set(listProjects({ index }));
      await ws.open(meta.id, 'reunioes');
      assert.equal(ws.error(), null);
      const selection: number[] = [];
      const total: number[] = [];
      for (let i = 0; i < 9; i++) {
        const previous = background;
        const stage = i % 2 ? 'requisitos' : 'ata';
        const start = performance.now();
        const done = ws.open(meta.id, stage);
        const view = ws.view();
        if (view.kind !== 'projeto' || view.stage !== stage) await done;
        selection.push(performance.now() - start);
        assert.deepEqual(ws.view(), { kind: 'projeto', id: meta.id, stage });
        await done;
        assert.ok(background && background !== previous);
        await background;
        total.push(performance.now() - start);
        assert.equal(ws.error(), null);
        await delay(0);
      }
      const median = (values: number[]) => values.sort((a, b) => a - b)[4]!.toFixed(3);
      console.log(label, 'mediana de 9 (ms)', { selecao: median(selection), total: median(total) });
    }
    await measure('Sem tags');
    for (const s of STAGES.slice(1)) await store.approve(dir, stagePaths(s.id), s.id + '-aprovado-v1', 'Aprovado por Ana');
    if (process.argv.includes('--sem-resposta')) {
      await ws.open(meta.id);
      lag = 1;
      const start = performance.now();
      for (let i = 0; i < 100; i++) await ws.open(meta.id, i % 2 ? 'ata' : 'requisitos');
      console.log('100 trocas sem resposta (ms)', performance.now() - start, { chamadas: dropped });
      assert.equal(dropped, 1);
      assert.deepEqual(ws.view(), { kind: 'projeto', id: meta.id, stage: 'ata' });
      ws.show({ kind: 'inicio' });
      return;
    }
    await measure('4 tags');
    db.exec('BEGIN');
    for (let i = 1; i < 10000; i++) index.upsert({ ...meta, id: String(i), dir: join(root, String(i)) });
    db.exec('COMMIT');
    await measure('4 tags, 10 mil projetos');
    lag = 500;
    await measure('4 tags, 10 mil projetos, atraso de 500 ms');
  } finally {
    db.close();
    rmSync(root, { recursive: true, force: true });
  }
}
void main();
