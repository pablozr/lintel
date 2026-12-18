import { spawn } from 'node:child_process';
import { createHash, type Hash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, mkdtemp, open, readFile, rename, rm, stat } from 'node:fs/promises';
import { availableParallelism, constants, setPriority, tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseVadOutput, parseWhisperJson, type Span, type Word } from '../domain/transcript';
import { WAV_HEADER_BYTES, wavHeader } from '../domain/wav';
import type { Transcriber } from '../ports';

interface ModelFile {
  file: string;
  bytes: number;
  sha256: string;
  url: string;
}

const HF = 'https://huggingface.co';

/** Os modelos que o benchmark escolhe (fase 3a), quantizados para caber em notebook. Hashes do LFS do Hugging Face. */
export const WHISPER_MODELS: Record<string, ModelFile> = {
  turbo: {
    file: 'ggml-large-v3-turbo-q5_0.bin',
    bytes: 574_041_195,
    sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2',
    url: `${HF}/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin`,
  },
  medium: {
    file: 'ggml-medium-q5_0.bin',
    bytes: 539_212_467,
    sha256: '19fea4b380c3a618ec4723c3eef2eb785ffba0d0538cf43f8f235e7b3b34220f',
    url: `${HF}/ggerganov/whisper.cpp/resolve/main/ggml-medium-q5_0.bin`,
  },
  small: {
    file: 'ggml-small-q5_1.bin',
    bytes: 190_085_487,
    sha256: 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb',
    url: `${HF}/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin`,
  },
};

const VAD_MODEL: ModelFile = {
  file: 'ggml-silero-v6.2.0.bin',
  bytes: 885_098,
  sha256: '2aa269b785eeb53a82983a20501ddf7c1d9c48e33ab63a41391ac6c9f7fb6987',
  url: `${HF}/ggml-org/whisper-vad/resolve/main/ggml-silero-v6.2.0.bin`,
};

/** 16 kHz, 16 bits mono: 32 bytes por milissegundo. */
const BYTES_PER_MS = 32;

/**
 * O whisper.cpp como processo filho (ADR-0009), com o binário em `resources/whisper` e os
 * modelos em `%APPDATA%/Lintel/modelos`. Os processos rodam com prioridade abaixo do normal
 * para a reunião seguinte não engasgar.
 */
export class WhisperTranscriber implements Transcriber {
  constructor(
    private readonly binDir: string,
    private readonly modelsDir: string,
  ) {}

  async prepare(model: string, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    if (!existsSync(join(this.binDir, 'whisper-cli.exe')))
      throw new Error(`O whisper.cpp não está em ${this.binDir}. Rode "npm run fetch:whisper" ou reinstale o Lintel.`);
    const missing: ModelFile[] = [];
    for (const file of [modelFile(model), VAD_MODEL])
      if ((await sizeOf(join(this.modelsDir, file.file))) !== file.bytes) missing.push(file);
    if (missing.length === 0) return;
    await mkdir(this.modelsDir, { recursive: true });
    const total = missing.reduce((sum, f) => sum + f.bytes, 0);
    let before = 0;
    let reported = -1;
    for (const file of missing) {
      await download(file, join(this.modelsDir, file.file), signal, (bytes) => {
        // Uma gravação no banco a cada 1%, não a cada pedaço da rede.
        const percent = Math.floor(((before + bytes) / total) * 100);
        if (percent !== reported) onProgress(percent / 100);
        reported = percent;
      });
      before += file.bytes;
    }
  }

  async speech(wavPath: string, signal: AbortSignal): Promise<Span[]> {
    const { stdout, stderr } = await this.run(
      'whisper-vad-speech-segments.exe',
      ['-vm', join(this.modelsDir, VAD_MODEL.file), '-f', wavPath, '-np'],
      signal,
    );
    return parseVadOutput(`${stdout}\n${stderr}`);
  }

  async transcribe(
    wavPath: string,
    window: Span,
    options: { model: string; prompt?: string },
    signal: AbortSignal,
  ): Promise<Word[]> {
    const dir = await mkdtemp(join(tmpdir(), 'lintel-whisper-'));
    try {
      const clip = join(dir, 'janela.wav');
      await cutWav(wavPath, clip, window);
      const args = [
        '-m', join(this.modelsDir, modelFile(options.model).file),
        '-f', clip,
        '-l', 'pt', // Nunca deixar o Whisper adivinhar o idioma (fase 3a).
        '--vad', '-vm', join(this.modelsDir, VAD_MODEL.file),
        '-ml', '1', '-sow', // Uma palavra por item, para os tempos por palavra.
        '-oj', '-of', join(dir, 'saida'),
        '-t', String(threads()),
        '-np',
      ];
      if (options.prompt) args.push('--prompt', options.prompt);
      await this.run('whisper-cli.exe', args, signal);
      const json: unknown = JSON.parse(await readFile(join(dir, 'saida.json'), 'utf8'));
      return parseWhisperJson(json, window.startMs);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  async measure(wavPath: string, window: Span, model: string, signal: AbortSignal): Promise<number> {
    const dir = await mkdtemp(join(tmpdir(), 'lintel-bench-'));
    try {
      const clip = join(dir, 'amostra.wav');
      await cutWav(wavPath, clip, window);
      // Sem VAD e sem saída em arquivo: só o custo do modelo, com as mesmas threads e prioridade da passada final.
      const args = ['-m', join(this.modelsDir, modelFile(model).file), '-f', clip, '-l', 'pt', '-nt', '-t', String(threads())];
      const started = performance.now();
      const { stderr } = await this.run('whisper-cli.exe', args, signal);
      const wall = performance.now() - started;
      // O whisper imprime os tempos dele; a carga do modelo sai da conta porque a passada final a paga uma vez por janela de 10 min.
      const timing = (name: string) => Number(new RegExp(`${name} time =\\s*([\\d.]+) ms`).exec(stderr)?.[1] ?? NaN);
      const net = timing('total') - timing('load');
      return Number.isFinite(net) && net > 0 ? net : wall;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  private run(exe: string, args: string[], signal: AbortSignal): Promise<{ stdout: string; stderr: string }> {
    return new Promise((resolve, reject) => {
      const child = spawn(join(this.binDir, exe), args, { cwd: this.binDir, windowsHide: true, signal });
      if (child.pid) {
        try {
          setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
        } catch {
          // Sem permissão para baixar a prioridade: roda assim mesmo.
        }
      }
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString('utf8')));
      child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString('utf8')));
      child.on('error', reject);
      child.on('close', (code) => {
        if (code === 0) resolve({ stdout, stderr });
        else {
          const tail = stderr.trim().split(/\r?\n/).slice(-3).join(' ');
          reject(new Error(`${exe} saiu com o código ${code}: ${tail || 'sem mensagem'}`));
        }
      });
    });
  }
}

/** Deixa um núcleo livre para o resto da máquina, e passar de 8 quase não acelera o whisper.cpp. */
function threads(): number {
  return Math.max(1, Math.min(8, availableParallelism() - 1));
}

function modelFile(model: string): ModelFile {
  const file = WHISPER_MODELS[model];
  if (!file) throw new Error(`Modelo do Whisper desconhecido: ${model}`);
  return file;
}

async function sizeOf(path: string): Promise<number | null> {
  try {
    return (await stat(path)).size;
  } catch {
    return null;
  }
}

/**
 * Baixa para `<arquivo>.part`, continuando de onde parou se o servidor aceitar `Range`, e só
 * renomeia depois de conferir o tamanho e o sha256.
 */
async function download(file: ModelFile, path: string, signal: AbortSignal, onBytes: (bytes: number) => void): Promise<void> {
  const part = `${path}.part`;
  const hash = createHash('sha256');
  let have = (await sizeOf(part)) ?? 0;
  if (have > file.bytes) {
    await rm(part);
    have = 0;
  }
  if (have > 0) await hashFile(part, hash);

  const response = await fetch(file.url, { signal, headers: have > 0 ? { Range: `bytes=${have}-` } : {} });
  if (!response.ok || !response.body) throw new Error(`Não foi possível baixar ${file.file}: HTTP ${response.status}.`);
  const handle = await open(part, response.status === 206 ? 'a' : 'w');
  let bytes = response.status === 206 ? have : 0;
  const digest = response.status === 206 ? hash : createHash('sha256');
  try {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      await handle.write(value);
      digest.update(value);
      bytes += value.byteLength;
      onBytes(bytes);
    }
  } finally {
    await handle.close();
  }
  const sha256 = digest.digest('hex');
  if (bytes !== file.bytes || sha256 !== file.sha256) {
    await rm(part, { force: true });
    throw new Error(`O download de ${file.file} veio corrompido. Tente de novo.`);
  }
  await rename(part, path);
}

function hashFile(path: string, hash: Hash): Promise<void> {
  return new Promise((resolve, reject) => {
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', resolve)
      .on('error', reject);
  });
}

/** Um WAV novo só com o trecho da janela, para o Whisper não ler a reunião inteira a cada chamada. */
async function cutWav(source: string, target: string, window: Span): Promise<void> {
  const input = await open(source, 'r');
  try {
    const { size } = await input.stat();
    const start = WAV_HEADER_BYTES + Math.floor(window.startMs) * BYTES_PER_MS;
    const length = Math.max(0, Math.min(Math.ceil(window.endMs - window.startMs) * BYTES_PER_MS, size - start));
    const data = Buffer.alloc(length);
    await input.read(data, 0, length, start);
    const output = await open(target, 'w');
    try {
      await output.write(wavHeader(length));
      await output.write(data);
    } finally {
      await output.close();
    }
  } finally {
    await input.close();
  }
}
