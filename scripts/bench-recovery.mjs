// npm run bench:recovery [-- projetos reuniõesPorProjeto]
// No PowerShell, para limitar o Node a um processador lógico, rode em uma sessão nova:
// (Get-Process -Id $PID).ProcessorAffinity = 1
// npm run bench:recovery
import { mkdtemp, rm } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { stringify } from 'yaml';

const root = await mkdtemp(join(tmpdir(), 'lintel-recovery-'));
try {
  const bundle = join(root, 'bench.cjs');
  await build({
    stdin: {
      contents: `
        export { FsMeetingFiles } from './adapters/fs-meeting-files';
        export { recoverRecordings } from './usecases/recover-recordings';
      `,
      resolveDir: join(import.meta.dirname, '../src/main/modules/meetings'),
    },
    platform: 'node',
    bundle: true,
    outfile: bundle,
  });
  const { FsMeetingFiles, recoverRecordings } = createRequire(import.meta.url)(bundle);
  const [projects = 50, meetings = 40] = process.argv.slice(2).map(Number);
  const dirs = Array.from({ length: projects }, (_, i) => join(root, 'projeto-' + i));
  const fixtures = Array.from({ length: meetings }, (_, i) => {
    const id = '2026-12-17-1430-' + i;
    const yaml = stringify({
      id, mode: 'online', headphones: true, micLabel: 'Microfone USB',
      startedAt: '2026-12-17T17:30:00.000Z', endedAt: '2026-12-17T18:30:00.000Z',
      durationSec: 3600, interrupted: false,
    });
    return { id, yaml };
  });
  for (const project of dirs) {
    for (const { id, yaml } of fixtures) {
      const dir = join(project, 'reunioes', id);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'meta.yaml'), yaml);
    }
  }

  async function measure() {
    const start = performance.now();
    await recoverRecordings({
      projectDirs: () => dirs,
      recordings: new Map(),
      files: new FsMeetingFiles(join(root, 'recovery.json')),
    });
    return Math.round(performance.now() - start);
  }
  const first = await measure();
  const runs = [];
  for (let i = 0; i < 5; i++) runs.push(await measure());
  console.log({ projects, meetings, first, runs, medianMs: runs.toSorted((a, b) => a - b)[2] });
} finally {
  await rm(root, { recursive: true, force: true });
}
