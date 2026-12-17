// Empacota o main e o preload com esbuild. `--watch` recompila ao salvar.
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
  // O preload roda com sandbox: só pode dar require em 'electron', então tudo vai junto no bundle.
  { ...shared, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload/preload.js' },
];

const contexts = await Promise.all(builds.map((options) => context(options)));
if (watch) {
  await Promise.all(contexts.map((ctx) => ctx.watch()));
} else {
  await Promise.all(contexts.map((ctx) => ctx.rebuild()));
  await Promise.all(contexts.map((ctx) => ctx.dispose()));
}
