// node scripts/bench-transcript.mjs [falas] — tempo no main, sem IPC, renderização nem player.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const lines = Number(process.argv[2] ?? 360);
const root = mkdtempSync(join(tmpdir(), 'lintel-transcript-'));
let db;
try {
  const outfile = join(root, 'bench.cjs');
  await build({
    stdin: {
      resolveDir: 'src/main',
      contents: `
        export { openDatabase } from './platform/db';
        export { SqliteJobQueue } from './platform/jobs/sqlite-job-queue';
        export { FsMeetingFiles } from './modules/meetings/adapters/fs-meeting-files';
        export { transcriptJson } from './modules/meetings/domain/transcript';
        export { readMeeting } from './modules/meetings/usecases/read-meeting';
        export { listMeetings } from './modules/meetings/usecases/list-meetings';
        export { readTranscript } from './modules/meetings/usecases/read-transcript';
      `,
    },
    bundle: true,
    platform: 'node',
    outfile,
  });
  const { openDatabase, SqliteJobQueue, FsMeetingFiles, transcriptJson, listMeetings, readMeeting, readTranscript } =
    createRequire(import.meta.url)(outfile);
  db = openDatabase(join(root, 'jobs.sqlite'));
  const queue = new SqliteJobQueue(db, {});
  const files = new FsMeetingFiles();
  const deps = {
    projectDir: () => root,
    files,
    transcripts: { latest: (projectDir, meetingId) => queue.latest('transcricao', { projectDir, meetingId }) },
  };
  const id = '2026-12-17-1430';
  const segments = Array.from({ length: lines }, (_, i) => {
    const startMs = i * 5000;
    const words = Array.from({ length: 16 }, (_, j) => ({
      startMs: startMs + j * 300, endMs: startMs + (j + 1) * 300, text: 'teste',
    }));
    return { startMs, endMs: startMs + 4800, speaker: 'voce', track: 'mic', text: words.map(w => w.text).join(' '), words };
  });
  await files.writeText(join(root, 'reunioes', id, 'transcricao.json'), transcriptJson({ model: 'parakeet', segments }));
  for (let count = 1; count <= 100; count++) {
    const folder = count === 1 ? id : id + '-' + count;
    await files.writeMeta(join(root, 'reunioes', folder), { id: folder, startedAt: new Date().toISOString() });
    if (count !== 1 && count !== 100) continue;
    const baseline = () => listMeetings(deps, 'p').then(list => list.find(m => m.id === id));
    const selected = () => readMeeting(deps, 'p', id);
    for (const summary of [baseline, selected]) {
      const times = [];
      const ready = [];
      for (let run = 0; run <= 5; run++) {
        const start = performance.now();
        const [meeting, transcript] = await Promise.all([
          summary(),
          readTranscript(deps, 'p', id).then(value => {
            if (run) ready.push(performance.now() - start);
            return value;
          }),
        ]);
        if (run) times.push(performance.now() - start);
        assert.equal(meeting.id, id);
        assert.equal(transcript.lines.length, lines);
      }
      const median = values => values.sort((a, b) => a - b)[2].toFixed(1);
      console.log({ count, lines, method: summary.name, medianMs: median(times), transcriptMs: median(ready) });
    }
  }
} finally {
  db?.close();
  rmSync(root, { recursive: true, force: true });
}
