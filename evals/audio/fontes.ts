// De onde vem o áudio do bench: as vozes sintéticas do Piper e a fala humana do MLS português,
// baixadas com sha256 fixado para o cache, fora do repositório.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { aparar, lerWav, TAXA, wav } from './sinal';

// ---------------------------------------------------------------- download

export async function sha256DoArquivo(caminho: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(caminho), hash);
  return hash.digest('hex');
}

export async function baixar(url: string, destino: string, sha256: string): Promise<void> {
  if (existsSync(destino) && (await sha256DoArquivo(destino)) === sha256) return;
  mkdirSync(join(destino, '..'), { recursive: true });
  console.log(`Baixando ${url}`);
  const resposta = await fetch(url);
  if (!resposta.ok || !resposta.body) throw new Error(`${url}: HTTP ${resposta.status}`);
  await pipeline(Readable.fromWeb(resposta.body as never), createWriteStream(`${destino}.part`));
  const veio = await sha256DoArquivo(`${destino}.part`);
  if (veio !== sha256) throw new Error(`${url}: sha256 ${veio}, esperado ${sha256}`);
  renameSync(`${destino}.part`, destino);
}

function rodar(programa: string, args: string[], cwd?: string): void {
  const r = spawnSync(programa, args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${programa} ${args.join(' ')}: ${r.stderr || r.error?.message}`);
}

export const ffmpeg = (args: string[]) => rodar('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);

/** Qualquer áudio que o ffmpeg lê, em amostras a 16 kHz mono. */
export function decodificar(dados: Uint8Array, temp: string): Float32Array {
  const entrada = join(temp, 'entrada.bin');
  const saida = join(temp, 'saida.wav');
  writeFileSync(entrada, dados);
  ffmpeg(['-i', entrada, '-ac', '1', '-ar', String(TAXA), '-c:a', 'pcm_s16le', saida]);
  return lerWav(readFileSync(saida));
}

/** O caminho da chamada: Opus de voz em mono a 28 kbps e de volta a 16 kHz, do mesmo tamanho. */
export const KBPS_OPUS = 28;

export function opus(x: Float32Array, pasta: string): Float32Array {
  const temp = mkdtempSync(join(pasta, 'opus-'));
  try {
    writeFileSync(join(temp, 'a.wav'), wav(x));
    ffmpeg(['-i', join(temp, 'a.wav'), '-ac', '1', '-c:a', 'libopus', '-b:a', `${KBPS_OPUS}k`, '-application', 'voip', join(temp, 'a.ogg')]);
    ffmpeg(['-i', join(temp, 'a.ogg'), '-ac', '1', '-ar', String(TAXA), '-c:a', 'pcm_s16le', join(temp, 'b.wav')]);
    const volta = lerWav(readFileSync(join(temp, 'b.wav')));
    const out = new Float32Array(x.length);
    out.set(volta.subarray(0, x.length));
    return out;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- vozes sintéticas

const TTS_RELEASE = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models';

/** As vozes pt-BR do Piper cuja licença permite este uso. A licença é a do MODEL_CARD de cada pacote. */
export const VOZES = [
  { id: 'faber', pacote: 'vits-piper-pt_BR-faber-medium', sha256: '7add3f923ad6bc25ca8a192805fd1a64d1b3893e4611c4a9719545a825039a83', licenca: 'CC0 (OHF-Voice/voice-datasets)' },
  { id: 'cadu', pacote: 'vits-piper-pt_BR-cadu-medium', sha256: 'aba78157d4b89acc17ddef15a70f4b2474f4c189d4de6035002ac7fec9d5d303', licenca: 'CC0 (OHF-Voice/voice-datasets)' },
  { id: 'jeff', pacote: 'vits-piper-pt_BR-jeff-medium', sha256: 'da4c870fc7b20600c74261b3e1dd1c816da2ce063e18c46e1f2cd86dea88f3f0', licenca: 'CC0 (OHF-Voice/voice-datasets)' },
  { id: 'edresson', pacote: 'vits-piper-pt_BR-edresson-low', sha256: '670569e755cc48cda0a2f6a3ccba0698815566297069961edcd5f7daaf3d47a5', licenca: 'CC BY 4.0 (Edresson/TTS-Portuguese-Corpus)' },
] as const;

export const VOZES_FORA = 'dii e miro: CC BY-NC-SA 4.0 no README do pacote (o card do Hugging Face diz BY-NC-ND), sem uso comercial';

export type VozId = (typeof VOZES)[number]['id'];

/**
 * O `sherpa-onnx-node` que o app usa (2.x) já não converte texto em fonemas. O motor que sintetiza é
 * o último 1.x, posto só no cache.
 */
export const MOTOR_TTS = [
  { pacote: 'sherpa-onnx-node', versao: '1.13.8', sha256: 'db2a7b8b18d950b6e9ca5c1c919afec33fd3dd2bfef1aade0bea5a9fe7a1f0f1' },
  { pacote: 'sherpa-onnx-win-x64', versao: '1.13.8', sha256: 'fe522f02a5c113c2567a43982107ef41ae517f9a431931e90731e7e4d4341073' },
];

/** O tar do Windows lê caminho com letra de unidade; o do Git Bash, não. */
const tar = (args: string[]) => rodar(join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'tar.exe'), args);

export async function prepararVozes(cache: string): Promise<void> {
  for (const m of MOTOR_TTS) {
    const pasta = join(cache, 'motor-tts', 'node_modules', m.pacote);
    if (existsSync(join(pasta, 'package.json'))) continue;
    const arquivo = join(cache, 'dl', `${m.pacote}-${m.versao}`, `${m.pacote}-${m.versao}.tgz`);
    await baixar(`https://registry.npmjs.org/${m.pacote}/-/${m.pacote}-${m.versao}.tgz`, arquivo, m.sha256);
    mkdirSync(pasta, { recursive: true });
    tar(['-xzf', arquivo, '-C', pasta, '--strip-components=1']);
  }
  for (const voz of VOZES) {
    const pasta = join(cache, 'vozes-tts', voz.pacote);
    if (existsSync(join(pasta, voz.pacote, 'tokens.txt'))) continue;
    const arquivo = join(cache, 'dl', voz.pacote, `${voz.pacote}.tar.bz2`);
    await baixar(`${TTS_RELEASE}/${voz.pacote}.tar.bz2`, arquivo, voz.sha256);
    mkdirSync(pasta, { recursive: true });
    tar(['-xjf', arquivo, '-C', pasta]);
  }
}

export interface Pedido {
  voz: VozId;
  texto: string;
}

/** As falas sintetizadas a 16 kHz, sem o silêncio das pontas, na ordem pedida. As já feitas vêm do cache. */
export function sintetizar(cache: string, raiz: string, pedidos: readonly Pedido[]): Float32Array[] {
  const destino = (p: Pedido) => join(cache, 'tts', p.voz, `${createHash('sha256').update(p.texto).digest('hex').slice(0, 24)}.wav`);
  const faltam = [...new Map(pedidos.filter((p) => !existsSync(destino(p))).map((p) => [destino(p), p])).values()];
  if (faltam.length) {
    const jobs = faltam.map((p) => {
      const voz = VOZES.find((v) => v.id === p.voz)!;
      const pasta = join(cache, 'vozes-tts', voz.pacote, voz.pacote);
      mkdirSync(join(cache, 'tts', p.voz), { recursive: true });
      const modelo = join(pasta, `${voz.pacote.replace('vits-piper-', '')}.onnx`);
      return { modelo, tokens: join(pasta, 'tokens.txt'), dataDir: join(pasta, 'espeak-ng-data'), texto: p.texto, saida: `${destino(p)}.bruto` };
    });
    const lista = join(cache, 'tts', 'pedidos.json');
    writeFileSync(lista, JSON.stringify(jobs));
    const r = spawnSync(process.execPath, [join(raiz, 'evals', 'audio', 'tts-worker.cjs'), join(cache, 'motor-tts'), lista], { stdio: 'inherit' });
    rmSync(lista);
    if (r.status !== 0) throw new Error(`A síntese de voz falhou (código ${r.status}).`);
    for (const p of faltam) {
      const bruto = `${destino(p)}.bruto`;
      const taxa = readFileSync(`${bruto}.taxa`, 'utf8');
      ffmpeg(['-f', 'f32le', '-ar', taxa, '-ac', '1', '-i', bruto, '-ar', String(TAXA), '-c:a', 'pcm_s16le', `${destino(p)}.part.wav`]);
      rmSync(bruto);
      rmSync(`${bruto}.taxa`);
      renameSync(`${destino(p)}.part.wav`, destino(p));
    }
  }
  return pedidos.map((p) => aparar(lerWav(readFileSync(destino(p)))));
}

// ---------------------------------------------------------------- fala humana: MLS português

export const MLS_REVISAO = '2e83e61823b4c47dcbcb1980bb88601274127609';
export const MLS_URL = `https://huggingface.co/datasets/facebook/multilingual_librispeech/resolve/${MLS_REVISAO}/portuguese`;

export const MLS_ARQUIVOS = [
  { id: 'dev', arquivo: 'dev-00000-of-00001.parquet', sha256: '1c4fe3c49acea4cf098e092647e5b32b13d3062eb85ca64230f8b18e997e7185' },
  { id: 'test', arquivo: 'test-00000-of-00001.parquet', sha256: '73317666498b6889851a72bea52b116c4744691dda4c8e66b8bd98af0496ba90' },
  { id: '9_hours', arquivo: '9_hours-00000-of-00001.parquet', sha256: '3f9c1167e2480a6b1bde427b6152e09fd167dd247f1b8a085ff9db125499f9bc' },
  { id: 'train-0', arquivo: 'train-00000-of-00006.parquet', sha256: '5146d1bc7ac1cdf8e81c7bd4c85771685984f1f3ae255de863079f844c80bfdc' },
  { id: 'train-3', arquivo: 'train-00003-of-00006.parquet', sha256: '35a63cd2b0adf253e2ab48a05e3f286d06bb4d6f81ef2e5025f92c2ccb391cbc' },
  { id: 'train-4', arquivo: 'train-00004-of-00006.parquet', sha256: '39fccb9d2516577a44c3d6d6cec166fe1ce4c54b013494fb9e4994a3e24afda0' },
];

export interface TrechoMls {
  arquivo: string;
  linha: number;
  id: string;
  falante: string;
  capitulo: string;
  segundos: number;
  texto: string;
}

const caminhoMls = (cache: string, id: string) => join(cache, 'mls', id, `${id}.parquet`);

async function ler(cache: string, id: string, colunas: string[], de?: number, ate?: number): Promise<Record<string, unknown>[]> {
  const { asyncBufferFromFile, parquetReadObjects } = await import('hyparquet');
  const opcoes = { file: await asyncBufferFromFile(caminhoMls(cache, id)), columns: colunas, utf8: false, ...(de === undefined ? {} : { rowStart: de, rowEnd: ate }) };
  return (await parquetReadObjects(opcoes as Parameters<typeof parquetReadObjects>[0])) as Record<string, unknown>[];
}

const texto = (v: unknown) => (v instanceof Uint8Array ? Buffer.from(v).toString('utf8') : String(v));

/** O índice de todos os trechos, sem o áudio. */
export async function indiceMls(cache: string): Promise<TrechoMls[]> {
  const trechos: TrechoMls[] = [];
  for (const a of MLS_ARQUIVOS) {
    await baixar(`${MLS_URL}/${a.arquivo}`, caminhoMls(cache, a.id), a.sha256);
    const linhas = await ler(cache, a.id, ['id', 'speaker_id', 'chapter_id', 'audio_duration', 'transcript']);
    linhas.forEach((l, linha) =>
      trechos.push({ arquivo: a.id, linha, id: texto(l['id']), falante: texto(l['speaker_id']), capitulo: texto(l['chapter_id']), segundos: Number(l['audio_duration']), texto: texto(l['transcript']) }),
    );
  }
  return [...new Map(trechos.map((t) => [t.id, t])).values()];
}

/** O áudio dos trechos pedidos, decodificado, por id. Cada arquivo é lido uma vez. */
export async function audiosMls(cache: string, trechos: readonly TrechoMls[], pasta: string): Promise<Map<string, Float32Array>> {
  const out = new Map<string, Float32Array>();
  const temp = mkdtempSync(join(pasta, 'mls-'));
  try {
    for (const arquivo of new Set(trechos.map((t) => t.arquivo))) {
      const pedidos = trechos.filter((t) => t.arquivo === arquivo);
      const linhas = await ler(cache, arquivo, ['audio']);
      for (const t of pedidos) {
        const audio = linhas[t.linha]!['audio'] as { bytes: Uint8Array };
        out.set(t.id, decodificar(audio.bytes, temp));
      }
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  return out;
}
