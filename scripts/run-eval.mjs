import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');

export async function runEval(entry, cache) {
  const outfile = join(root, 'node_modules', '.cache', cache, 'run.cjs');

  await build({
    entryPoints: [join(root, 'evals', entry)],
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
}
