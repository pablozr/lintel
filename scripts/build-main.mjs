// Empacota o main e o preload com esbuild. `--watch` recompila ao salvar.
import { cpSync, rmSync } from 'node:fs';
import { context } from 'esbuild';

const watch = process.argv.includes('--watch');

const shared = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  sourcemap: true,
  external: ['electron'],
  logLevel: 'info',
};

const builds = [
  // O main pode usar node_modules em runtime (electron-updater e, depois, módulos nativos).
  { ...shared, entryPoints: ['src/main/main.ts'], outfile: 'dist/main/main.js', packages: 'external' },
  // O cancelamento de eco roda num utilityProcess (ADR-0019); o AEC3 em WASM vem do node_modules.
  {
    ...shared,
    entryPoints: ['src/main/modules/meetings/adapters/echo-worker.ts'],
    outfile: 'dist/main/echo-worker.js',
    packages: 'external',
  },
  // A separação de falantes também (ADR-0015): o addon do sherpa-onnx vem do node_modules.
  {
    ...shared,
    entryPoints: ['src/main/modules/meetings/adapters/diarize-worker.ts'],
    outfile: 'dist/main/diarize-worker.js',
    packages: 'external',
  },
  // E a passada final com o Parakeet (ADR-0026), também com o sherpa-onnx.
  {
    ...shared,
    entryPoints: ['src/main/modules/meetings/adapters/parakeet-worker.ts'],
    outfile: 'dist/main/parakeet-worker.js',
    packages: 'external',
  },
  // O preload roda com sandbox: só pode dar require em 'electron', então tudo vai junto no bundle.
  { ...shared, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload/preload.js' },
];

// As skills são markdown lido em runtime (ADR-0007): vão ao lado do main.js. No watch, rode o build de novo ao editar uma.
rmSync('dist/main/skills', { recursive: true, force: true });
cpSync('src/main/modules/workflow/skills', 'dist/main/skills', { recursive: true });

const contexts = await Promise.all(builds.map((options) => context(options)));
if (watch) {
  await Promise.all(contexts.map((ctx) => ctx.watch()));
} else {
  await Promise.all(contexts.map((ctx) => ctx.rebuild()));
  await Promise.all(contexts.map((ctx) => ctx.dispose()));
}
