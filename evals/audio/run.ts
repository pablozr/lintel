// O bench de áudio (`docs/evals/README.md`): roda a cadeia de áudio de produção em cenas montadas e
// compara com a verdade. Grava um JSON por cenário e um resumo com as metas.
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { cpus, release, totalmem } from 'node:os';
import { join, resolve } from 'node:path';
import { FINAL_MODEL } from '../../src/main/modules/meetings/domain/benchmark';
import { cosine, VOICE_THRESHOLDS } from '../../src/main/modules/meetings/domain/speakers';
import { ParakeetTranscriber } from '../../src/main/modules/meetings/adapters/parakeet-transcriber';
import { SherpaDiarizer } from '../../src/main/modules/meetings/adapters/sherpa-diarizer';
import { WhisperTranscriber } from '../../src/main/modules/meetings/adapters/whisper-transcriber';
import { cacheExterno } from './cache';
import { deriva } from './deriva';
import { indiceMls, prepararVozes, sintetizar, VOZES, VOZES_FORA } from './fontes';
import { segundaReuniao, vozes } from './humanas';
import type { Ambiente } from './pipeline';
import { onlineFone, onlineSemFone, presencial } from './reunioes';
import { vocabulario } from './vocabulario';

const CENARIOS = ['online-fone', 'online-sem-fone', 'presencial-3p', 'segunda-reuniao', 'vozes', 'vocabulario', 'deriva'] as const;
type Cenario = (typeof CENARIOS)[number];

const USO = `Uso: npm run bench:audio -- <${CENARIOS.join('|')}|todos> [--cache <pasta>] [--saida <pasta>] [--modelos <pasta>] [--minutos 60] [--preparar]`;

export async function main(argv: string[], raiz: string): Promise<number> {
  const args = [...argv];
  const flag = (nome: string) => {
    const i = args.indexOf(nome);
    return i === -1 ? null : (args.splice(i, 2)[1] ?? null);
  };
  const so = args.includes('--preparar');
  if (so) args.splice(args.indexOf('--preparar'), 1);
  const cache = resolve(flag('--cache') ?? join(process.env['LOCALAPPDATA'] ?? '', 'lintel-bench-audio'));
  const saida = resolve(flag('--saida') ?? join(cache, 'resultados'));
  const modelos = resolve(flag('--modelos') ?? join(cache, 'modelos'));
  const minutos = Number(flag('--minutos') ?? 60);
  const pedido = args[0] ?? (so ? 'todos' : '');
  const lista = pedido === 'todos' ? [...CENARIOS] : CENARIOS.filter((c) => c === pedido);
  if (!lista.length || args.length > 1 || !Number.isFinite(minutos) || minutos <= 0) {
    console.error(USO);
    return 2;
  }
  // Áudio e embeddings não podem cair no repositório.
  if (!cacheExterno(raiz, cache)) throw new Error('O cache precisa ficar fora do repositório.');
  mkdirSync(saida, { recursive: true });
  const amb: Ambiente = { raiz, cache, saida, modelos };
  await prepararModelos(amb);
  if (so) {
    await prepararVozes(cache);
    await indiceMls(cache);
    console.log('Modelos, vozes e corpus no cache.');
    return 0;
  }

  const rodar: Record<Cenario, () => Promise<object>> = {
    'online-fone': () => onlineFone(amb),
    'online-sem-fone': () => onlineSemFone(amb),
    'presencial-3p': () => presencial(amb),
    'segunda-reuniao': () => segundaReuniao(amb),
    vozes: () => vozes(amb),
    vocabulario: () => vocabulario(amb),
    deriva: () => deriva(amb, minutos),
  };
  let falhas = 0;
  for (const cenario of lista) {
    console.log(`\n=== ${cenario}`);
    try {
      const extra = cenario === 'online-fone' ? { vozesSinteticas: await distincao(amb) } : {};
      const resultado = { cenario, maquina: maquina(), ...extra, ...(await rodar[cenario]()) };
      writeFileSync(join(saida, `${cenario}.json`), JSON.stringify(resultado, null, 2));
      console.log(JSON.stringify(resultado, null, 2));
    } catch (error) {
      falhas++;
      console.error(`${cenario}: ${error instanceof Error ? error.stack : String(error)}`);
    }
  }
  return falhas ? 1 : 0;
}

const maquina = () => ({ cpu: cpus()[0]?.model.trim(), threads: cpus().length, ramGb: Math.round(totalmem() / 2 ** 30), windows: release() });

/** Os modelos na pasta do bench, baixados pelo mecanismo do app. Os que o app já tem são copiados. */
async function prepararModelos(amb: Ambiente): Promise<void> {
  mkdirSync(amb.modelos, { recursive: true });
  const doApp = join(process.env['APPDATA'] ?? '', 'Lintel', 'modelos');
  if (existsSync(doApp))
    for (const arquivo of readdirSync(doApp))
      if (!arquivo.endsWith('.part') && !existsSync(join(amb.modelos, arquivo))) copyFileSync(join(doApp, arquivo), join(amb.modelos, arquivo));
  const sinal = new AbortController().signal;
  const whisper = new WhisperTranscriber(join(amb.raiz, 'resources', 'whisper'), amb.modelos);
  await new ParakeetTranscriber(whisper, '', amb.modelos).prepare(FINAL_MODEL, () => {}, sinal);
  await new SherpaDiarizer('', amb.modelos).prepare({ denoise: false }, () => {}, sinal);
}

const FRASES = [
  'Bom dia, pessoal. Vamos começar pela agenda da semana que vem.',
  'Eu acho que o prazo ficou apertado, mas dá para entregar até sexta.',
  'Pode anotar que a decisão sobre o pagamento fica para a próxima reunião.',
];

/** As vozes sintéticas são mesmo pessoas diferentes para o modelo de falante do app? */
async function distincao(amb: Ambiente) {
  await prepararVozes(amb.cache);
  const { SpeakerEmbeddingExtractor } = createRequire(__filename)('sherpa-onnx-node') as typeof import('sherpa-onnx-node');
  const extractor = new SpeakerEmbeddingExtractor({ model: join(amb.modelos, 'nemo_en_titanet_small.onnx'), numThreads: 4 });
  const vetores = VOZES.map((voz) =>
    sintetizar(amb.cache, amb.raiz, FRASES.map((texto) => ({ voz: voz.id, texto }))).map((samples) => {
      const stream = extractor.createStream();
      stream.acceptWaveform({ sampleRate: 16_000, samples });
      stream.inputFinished();
      return Array.from(extractor.compute(stream, false));
    }),
  );
  const mesma: number[] = [];
  const outras: number[] = [];
  vetores.forEach((a, i) =>
    vetores.forEach((b, j) =>
      a.forEach((x, k) => b.forEach((y, l) => (i < j || (i === j && k < l)) && (i === j ? mesma : outras).push(cosine(x, y)))),
    ),
  );
  const dois = (n: number) => Math.round(n * 100) / 100;
  return {
    usadas: VOZES.map((v) => ({ voz: v.id, licenca: v.licenca })),
    fora: VOZES_FORA,
    menorMesmaVoz: dois(Math.min(...mesma)),
    maiorEntreVozes: dois(Math.max(...outras)),
    limiares: VOICE_THRESHOLDS,
  };
}
