// O bench de áudio (`docs/evals/README.md`): empacota `evals/audio/run.ts` com o esbuild e roda no
// Node; a passada final abre o Electron pelo `bench-pipeline.mjs`. Baixa áudio e modelos: fora do CI.
//
// Uso: npm run bench:audio -- <cenário|todos> [--cache <pasta>] [--saida <pasta>] [--preparar] [--minutos 60]
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const outfile = join(root, 'node_modules', '.cache', 'lintel-bench-audio', 'run.cjs');

await build({
  entryPoints: [join(root, 'evals', 'audio', 'run.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  packages: 'external',
  logLevel: 'error',
  outfile,
});
const { main } = createRequire(import.meta.url)(outfile);
try {
  process.exitCode = await main(process.argv.slice(2), root);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
