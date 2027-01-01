// O eval das etapas de agente (`docs/evals/README.md`): empacota `evals/run.ts` com o esbuild e roda
// no Node, fora do Electron. Gasta assinatura: não roda no CI.
//
// Uso: npm run eval -- --etapa <ata|requisitos|arquitetura|roadmap|estresse|injecao> [--agente claude] [--juiz codex] [--vezes 3] [--casos a,b]
import { runEval } from './run-eval.mjs';

await runEval('run.ts', 'lintel-eval');
