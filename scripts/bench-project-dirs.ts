// PowerShell, em um processador lógico (execute numa sessão descartável):
// (Get-Process -Id $PID).ProcessorAffinity = 256
// npx esbuild scripts/bench-project-dirs.ts --bundle --platform=node --outfile=dist/bench-project-dirs.cjs
// node dist/bench-project-dirs.cjs
import { deepStrictEqual } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteProjectIndex } from '../src/main/modules/projects/adapters/sqlite-project-index';
import { openDatabase } from '../src/main/platform/db';

function medianMs(read: () => string[], expected: string[]): number {
  deepStrictEqual(read(), expected);
  const times = Array.from({ length: 11 }, () => {
    const start = performance.now();
    const dirs = read();
    const elapsed = performance.now() - start;
    deepStrictEqual(dirs, expected);
    return elapsed;
  });
  return times.sort((a, b) => a - b)[5]!;
}

const root = mkdtempSync(join(tmpdir(), 'lintel-project-dirs-'));
const db = openDatabase(join(root, 'lintel.sqlite'));
try {
  const index = new SqliteProjectIndex(db);
  const before = () => index.list().map((project) => project.dir);
  let i = 0;
  for (const size of [10, 1000, 10000]) {
    db.exec('BEGIN');
    for (; i < size; i++) {
      index.upsert({
        id: String(i),
        name: `Projeto ${i}`,
        dir: join(root, `projeto-${Math.floor(i / 2)}`),
        createdAt: new Date(i % 30).toISOString(),
        archived: i % 3 === 0,
      });
    }
    db.exec('COMMIT');
    const expected = before();
    console.log({ size, beforeMs: medianMs(before, expected), afterMs: medianMs(() => index.listDirs(), expected) });
  }
} finally {
  db.close();
  rmSync(root, { recursive: true, force: true });
}
