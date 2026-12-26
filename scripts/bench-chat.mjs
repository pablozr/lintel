// node --expose-gc scripts/bench-chat.mjs
// Mede só a escolha da skill ao continuar uma sessão, sem Git nem provedor.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSync } from 'esbuild';

if (!global.gc) throw new Error('Use node --expose-gc scripts/bench-chat.mjs');
const bundle = buildSync({
  stdin: {
    contents: `export { openDatabase } from './src/main/platform/db';
               export { SqliteChatStore } from './src/main/modules/workflow/adapters/sqlite-chat-store';`,
    resolveDir: process.cwd(),
  },
  platform: 'node', format: 'esm', bundle: true, write: false,
});
const { openDatabase, SqliteChatStore } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

function measure(read, expected) {
  const ms = [], heap = [];
  for (let i = 0; i < 7; i++) {
    global.gc();
    const before = process.memoryUsage().heapUsed;
    const start = performance.now();
    const previous = read();
    ms.push(performance.now() - start);
    heap.push((process.memoryUsage().heapUsed - before) / 1024 ** 2);
    assert.equal(previous?.id, expected);
  }
  const median = (values) => values.sort((a, b) => a - b)[3].toFixed(4);
  return { ms: median(ms), heapMiB: median(heap) };
}

function bench(db, turns) {
  const projectId = String(turns);
  db.prepare("INSERT INTO projects (id, name, dir, created_at) VALUES (?, 'Portal', ?, '2026-12-17')").run(projectId, projectId);
  const chat = new SqliteChatStore(db);
  const stage = 'ata', provider = 'claude';
  const session = chat.createSession(projectId, stage, provider);
  chat.setProviderSession(session.id, 'sessao', null);
  const diff = '+ text with words\n'.repeat(4096);
  let expected, current;
  db.exec('BEGIN');
  for (let i = 0; i <= turns; i++) {
    const run = chat.createRun({ projectId, stage, provider, sessionId: session.id, skill: 'eco', request: 'oi', model: null, effort: null });
    chat.addMessage(projectId, stage, { runId: run.id, role: 'voce', provider: null, text: 'oi' });
    if (i === turns) {
      current = run.id;
      break;
    }
    chat.addMessage(projectId, stage, { runId: run.id, role: 'agente', provider, text: 'olá', diff });
    expected = run.id;
  }
  db.exec('COMMIT');
  const before = measure(() => {
    const history = chat.messages(projectId, stage).filter((m) => m.runId !== current);
    const previous = [...history].reverse().find((m) => m.role === 'voce' && m.runId);
    return previous?.runId ? chat.getRun(previous.runId) : null;
  }, expected);
  const after = measure(() => {
    const id = chat.previousUserRunId(projectId, stage, current);
    return id ? chat.getRun(id) : null;
  }, expected);
  console.log({ turns, before, after });
}

const dir = mkdtempSync(join(tmpdir(), 'lintel-chat-'));
try {
  const db = openDatabase(join(dir, 'chat.sqlite'));
  try {
    for (const turns of [10, 100, 1000]) bench(db, turns);
  } finally {
    db.close();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
