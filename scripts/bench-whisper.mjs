// Mede o Whisper nesta máquina com a mesma regra da primeira transcrição do app (ADR-0009).
// Uso: npm run bench:whisper -- arquivo.wav [--modelos <pasta>] [--todos]
//   arquivo.wav  WAV 16 kHz mono 16 bits com pelo menos 15 s de fala seguida
//   --modelos    onde ficam os modelos (padrão: a pasta do app, %APPDATA%/Lintel/modelos)
//   --todos      mede também o turbo e o medium, para comparar (a passada final é do Parakeet, ADR-0026)
// Baixa o modelo que faltar. Precisa de `npm run fetch:whisper` antes.
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? null : (args.splice(i, 2)[1] ?? null);
};
const all = args.includes('--todos');
const modelsDir = flag('--modelos') ?? join(process.env.APPDATA ?? '', 'Lintel', 'modelos');
const file = args.find((a) => !a.startsWith('--'));
const wav = file && resolve(file);
if (!wav) {
  console.error('Uso: npm run bench:whisper -- arquivo.wav [--modelos <pasta>] [--todos]');
  process.exit(1);
}

// O benchmark do app é TypeScript: empacota só o que o script usa, sem o Electron.
const meetings = 'src/main/modules/meetings';
const temp = mkdtempSync(join(tmpdir(), 'lintel-bench-'));
const bundle = join(temp, 'bench.mjs');
await build({
  stdin: {
    contents: [
      `export { WhisperTranscriber } from './${meetings}/adapters/whisper-transcriber';`,
      `export { benchmarkWhisper } from './${meetings}/usecases/benchmark-whisper';`,
      `export { benchmarkSample } from './${meetings}/domain/benchmark';`,
      `export { planWindows } from './${meetings}/domain/transcript';`,
    ].join('\n'),
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outfile: bundle,
  logLevel: 'error',
});
const { WhisperTranscriber, benchmarkWhisper, benchmarkSample, planWindows } = await import(pathToFileURL(bundle).href);
rmSync(temp, { recursive: true, force: true });

const whisper = new WhisperTranscriber(join(root, 'resources', 'whisper'), modelsDir);
const signal = new AbortController().signal;
const durationMs = (statSync(wav).size - 44) / 32;
let shown = '';
const onDownload = (model, fraction) => {
  const line = `baixando ${model}: ${Math.round(fraction * 100)}%`;
  if (line !== shown) process.stdout.write(`\r${(shown = line)}${fraction === 1 ? '\n' : ''}`);
};

await whisper.prepare('small', (f) => onDownload('small', f), signal);
const sample = benchmarkSample(planWindows('mic', await whisper.speech(wav, signal), durationMs));
if (!sample) {
  console.error('O arquivo precisa de pelo menos 15 s de fala seguida.');
  process.exit(1);
}
console.log(`Amostra: ${(sample.startMs / 1000).toFixed(1)} s a ${(sample.endMs / 1000).toFixed(1)} s de ${wav}`);
const result = await benchmarkWhisper(
  { transcriber: whisper },
  { wavPath: wav, sample, all, now: new Date().toISOString() },
  { signal, onDownload, onMeasure: (model) => console.log(`medindo ${model}...`) },
);

console.log('\nmodelo   fator   1 h de fala leva');
for (const [model, rtf] of Object.entries(result.rtf))
  console.log(`${model.padEnd(8)} ${rtf.toFixed(2).padStart(5)}   ~${Math.round(rtf * 60)} min`);
console.log(`\nEscolha: ${result.model}. Ao vivo: ${result.live ? 'ligado' : 'desligado'}.`);
