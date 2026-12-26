// node scripts/bench-markdown.mjs — mediana de quatro streams, em ms, sem Angular ou DOM.
import { createMarkdownStream, parseMarkdown } from '../src/shared/markdown.ts';

const sample = '## Resumo da pauta\n\n- **Ana** comentou a etapa atual.\n- **Marina** pediu mais uma semana.\n\n'.repeat(400);
const parsers = { completo: () => parseMarkdown, incremental: createMarkdownStream };
for (const step of [16, 256, 1024]) {
  for (const size of [2048, 8192, 32768]) {
    for (const [mode, create] of Object.entries(parsers)) {
      const times = [];
      for (let run = 0; run < 4; run++) {
        const parse = create();
        const start = performance.now();
        for (let end = step; end <= size; end += step) parse(sample.slice(0, end));
        times.push(performance.now() - start);
      }
      times.sort((a, b) => a - b);
      console.log({ step, size, mode, ms: ((times[1] + times[2]) / 2).toFixed(2) });
    }
  }
}
