// O bench de áudio (`docs/evals/README.md`): empacota `evals/audio/run.ts` com o esbuild e roda no
// Node; a passada final abre o Electron pelo `bench-pipeline.mjs`. Baixa áudio e modelos: fora do CI.
//
// Uso: npm run bench:audio -- <cenário|todos> [--cache <pasta>] [--saida <pasta>] [--preparar] [--minutos 60]
import { runEval } from './run-eval.mjs';

await runEval('audio/run.ts', 'lintel-bench-audio');
