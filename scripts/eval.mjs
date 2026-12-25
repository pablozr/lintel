// O eval das etapas de agente (`docs/evals/README.md`): empacota `evals/run.ts` com o esbuild e roda
// no Node, fora do Electron. Gasta assinatura: não roda no CI.
//
// Uso: npm run eval -- --etapa <ata|requisitos|arquitetura|roadmap|injecao> [--agente claude] [--juiz codex] [--vezes 3] [--casos a,b]
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const outfile = join(root, 'node_modules', '.cache', 'lintel-eval', 'run.cjs');

await build({
  entryPoints: [join(root, 'evals', 'run.ts')],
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
