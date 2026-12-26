// node scripts/bench-jobs.mjs [--grande] — SQLite em disco e 100 meta.yaml reais.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const temp = mkdtempSync(join(tmpdir(), 'lintel-jobs-'));
try {
  const outfile = join(temp, 'bench.cjs');
  await build({
    stdin: {
      resolveDir: resolve(import.meta.dirname, '../src/main'),
      contents: `
        export { openDatabase } from './platform/db';
        export { migrations } from './platform/db/migrations';
        export { SqliteJobQueue } from './platform/jobs/sqlite-job-queue';
        export { FsMeetingFiles } from './modules/meetings/adapters/fs-meeting-files';
        export { listMeetings } from './modules/meetings/usecases/list-meetings';
      `,
    },
    bundle: true,
    platform: 'node',
    outfile,
  });
  const { openDatabase, migrations, SqliteJobQueue, FsMeetingFiles, listMeetings } = createRequire(import.meta.url)(outfile);
  const files = new FsMeetingFiles();
  const projectDir = join(temp, 'projeto-0');
  const ids = Array.from({ length: 100 }, (_, i) => `2026-01-01-${String(i).padStart(4, '0')}`);
  for (const id of ids) await files.writeMeta(join(projectDir, 'reunioes', id), { id, startedAt: new Date().toISOString() });

  async function read(db) {
    const queue = new SqliteJobQueue(db, {});
    const transcripts = { latest: (projectDir, meetingId) => queue.latest('transcricao', { projectDir, meetingId }) };
    const latest = await median(() => {
      for (const id of ids) assert.equal(transcripts.latest(projectDir, id)?.state, 'pronto');
    });
    const list = await median(async () => {
      const meetings = await listMeetings({ projectDir: () => projectDir, files, transcripts }, '0');
      assert.equal(meetings.length, ids.length);
    });
    return { latest, list };
  }

  function insert(db, count) {
    const stmt = db.prepare(`INSERT INTO jobs (id,type,input,state,progress,created_at,updated_at)
      VALUES (?, 'transcricao', ?, 'pronto', 1, ?, ?)`);
    const start = performance.now();
    db.exec('BEGIN');
    for (let i = 0; i < count; i++) {
      const input = { projectDir: join(temp, 'projeto-' + Math.floor(i / 100)), meetingId: ids[i % 100] };
      const now = new Date(i).toISOString();
      stmt.run(String(i), JSON.stringify(input), now, now);
    }
    db.exec('COMMIT');
    return performance.now() - start;
  }

  // Cada chamada grava em autocommit e inicia o job. Espera a fila esvaziar fora do cronômetro.
  async function enqueue(db) {
    const queue = new SqliteJobQueue(db, { transcricao: async () => {} });
    const times = [];
    for (const meetingId of ids) {
      const start = performance.now();
      queue.enqueue('transcricao', { projectDir, meetingId });
      times.push(performance.now() - start);
      await queue.idle();
    }
    times.sort((a, b) => a - b);
    return { p50: times[49], p95: times[94] };
  }

  console.log(process.version, process.versions.sqlite, 'ms, mediana de 5 leituras');
  for (const count of process.argv.includes('--grande') ? [100000] : [100, 1000, 10000]) {
    const file = join(temp, count + '.sqlite');
    const old = openDatabase(file, migrations.slice(0, 4));
    const write = insert(old, count);
    console.log(count, 'v4', { write, ...(await read(old)) });
    old.close();
    const size = statSync(file).size;
    const start = performance.now();
    const upgraded = openDatabase(file);
    const upgrade = performance.now() - start;
    const after = await read(upgraded);
    upgraded.close();
    const fresh = openDatabase(file + '.new');
    const baseline = openDatabase(file + '.old', migrations.slice(0, 4));
    insert(baseline, count);
    console.log(count, 'atual', { write: insert(fresh, count), upgrade, bytes: statSync(file).size - size, ...after });
    console.log(count, 'enqueue (ms/job)', { v4: await enqueue(baseline), atual: await enqueue(fresh) });
    baseline.close();
    fresh.close();
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}

async function median(run) {
  const times = [];
  for (let i = 0; i < 5; i++) {
    const start = performance.now();
    await run();
    times.push(performance.now() - start);
  }
  return times.sort((a, b) => a - b)[2];
}
