// Empacota o main e o preload com esbuild. `--watch` recompila ao salvar.
import { cpSync, rmSync } from 'node:fs';
import { context } from 'esbuild';
import { mcpBuild } from './mcp-build.mjs';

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
  ...['echo', 'diarize', 'parakeet'].map((name) => ({
    ...shared,
    entryPoints: [`src/main/modules/meetings/adapters/${name}-worker.ts`],
    outfile: `dist/main/${name}-worker.js`,
    packages: 'external',
  })),
  { ...shared, ...mcpBuild },
  // O preload roda com sandbox: só pode dar require em 'electron', então tudo vai junto no bundle.
  ...['preload', 'mini-preload'].map((name) => ({ ...shared, entryPoints: [`src/preload/${name}.ts`], outfile: `dist/preload/${name}.js` })),
];

// As skills são markdown lido em runtime (ADR-0007): vão ao lado do main.js. No watch, rode o build de novo ao editar uma.
rmSync('dist/main/skills', { recursive: true, force: true });
cpSync('src/main/modules/workflow/skills', 'dist/main/skills', { recursive: true });

// O dev só abre o Electron depois da primeira compilação de cada entrada.
if (watch && process.send) {
  const pending = new Set(builds);
  for (const options of builds) {
    options.plugins = [...(options.plugins ?? []), {
      name: 'dev-ready',
      setup(build) {
        build.onEnd(({ errors }) => {
          if (!pending.size) return;
          if (errors.length) process.send('failed');
          else if (pending.delete(options) && !pending.size) process.send('ready');
        });
      },
    }];
  }
}

const contexts = await Promise.all(builds.map((options) => context(options)));
if (watch) {
  await Promise.all(contexts.map((ctx) => ctx.watch()));
} else {
  await Promise.all(contexts.map((ctx) => ctx.rebuild()));
  await Promise.all(contexts.map((ctx) => ctx.dispose()));
}
