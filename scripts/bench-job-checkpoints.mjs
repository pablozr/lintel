// node scripts/bench-job-checkpoints.mjs [reuniões] — execute também na base para comparar.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const count = Number(process.argv[2] ?? 100);
const span = (i, ms) => ({ startMs: i * ms, endMs: (i + 1) * ms });
const checkpoint = JSON.stringify({
  stage: 'trechos',
  model: 'parakeet',
  windows: Array.from({ length: 6 }, (_, i) => ({ ...span(i, 600000), track: 'mic' })),
  words: Array.from({ length: 6 }, (_, i) =>
    Array.from({ length: 1500 }, (_, j) => ({ ...span(i * 1500 + j, 400), text: 'projeto' })),
  ),
  speakers: { mic: Array.from({ length: 900 }, (_, i) => ({ ...span(i, 4000), speaker: i % 3 })) },
});

async function median(run) {
  const times = [];
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    await run();
    times.push(performance.now() - start);
  }
  return times.sort((a, b) => a - b)[1];
}

const temp = mkdtempSync(join(tmpdir(), 'lintel-checkpoints-'));
try {
  const outfile = join(temp, 'bench.cjs');
  await build({
    stdin: {
      resolveDir: resolve(import.meta.dirname, '../src/main'),
      contents: `
        export { openDatabase } from './platform/db';
        export { SqliteJobQueue } from './platform/jobs/sqlite-job-queue';
        export { FsMeetingFiles } from './modules/meetings/adapters/fs-meeting-files';
        export { listMeetings } from './modules/meetings/usecases/list-meetings';
      `,
    },
    bundle: true,
    platform: 'node',
    outfile,
  });
  const { openDatabase, SqliteJobQueue, FsMeetingFiles, listMeetings } = createRequire(import.meta.url)(outfile);
  const db = openDatabase(join(temp, 'bench.sqlite'));
  try {
    const files = new FsMeetingFiles();
    const queue = new SqliteJobQueue(db, {});
    // Na base anterior à otimização, a tela consultava latest.
    const status = (queue.latestStatus ?? queue.latest).bind(queue);
    const transcripts = { latest: (projectDir, meetingId) => status('transcricao', { projectDir, meetingId }) };
    const ids = Array.from({ length: count }, (_, i) => String(i));
    const insert = db.prepare(`INSERT INTO jobs (id,type,input,state,progress,checkpoint,created_at,updated_at)
      VALUES (?, 'transcricao', ?, 'pronto', 1, ?, ?, ?)`);
    db.exec('DROP INDEX IF EXISTS jobs_transcricao_reuniao; BEGIN');
    for (const id of ids) {
      const startedAt = new Date(Number(id) * 3600000).toISOString();
      await files.writeMeta(join(temp, 'reunioes', id), { id, startedAt, mode: 'presencial' });
      insert.run(id, JSON.stringify({ projectDir: temp, meetingId: id }), checkpoint, startedAt, startedAt);
    }
    db.exec('COMMIT');
    console.log(process.version, process.versions.sqlite, { count, bytes: Buffer.byteLength(checkpoint), cpu: availableParallelism() });
    for (const index of [false, true]) {
      if (index) db.exec(`CREATE INDEX jobs_transcricao_reuniao ON jobs (
        json_extract(input, '$.projectDir'), json_extract(input, '$.meetingId'), created_at
      ) WHERE type = 'transcricao'`);
      const list = await median(() => assert.equal(queue.list().length, count));
      const latest = await median(() => {
        for (const id of ids) assert.equal(transcripts.latest(temp, id)?.state, 'pronto');
      });
      const meetings = await median(async () => {
        const rows = await listMeetings({ files, transcripts, projectDir: () => temp }, '0');
        assert.equal(rows.length, count);
        assert.ok(rows.every((row) => row.transcript?.state === 'pronta'));
      });
      console.log('Mediana de 3 em ms', { index, list, latest, meetings });
    }
  } finally {
    db.close();
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
