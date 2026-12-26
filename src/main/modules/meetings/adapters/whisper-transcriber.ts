import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, open, readFile, rm } from 'node:fs/promises';
import { availableParallelism, constants, setPriority, tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseVadOutput, parseWhisperJson, type Span, type Word } from '../domain/transcript';
import { WAV_HEADER_BYTES, wavHeader } from '../domain/wav';
import type { Transcriber } from '../ports';
import { ensureModels, missingBytes, type ModelFile } from './model-files';

const HF = 'https://huggingface.co';

/** Modelos do ao vivo, do comparativo e dos checkpoints anteriores ao Parakeet (ADR-0026). */
export const WHISPER_MODELS: Record<string, ModelFile> = {
  // O q8_0, não o q5_0: em CPU com AVX2 o ggml reempacota o q8_0 para o encoder, que é quase todo o
  // tempo. Mediu 17% a menos no Whisper da passada no Ryzen 5 5600G, com as mesmas palavras, por
  // 300 MB a mais de download.
  turbo: {
    file: 'ggml-large-v3-turbo-q8_0.bin',
    bytes: 874_188_075,
    sha256: '317eb69c11673c9de1e1f0d459b253999804ec71ac4c23c17ecf5fbe24e259a1',
    url: `${HF}/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-large-v3-turbo-q8_0.bin`,
  },
  medium: {
    file: 'ggml-medium-q5_0.bin',
    bytes: 539_212_467,
    sha256: '19fea4b380c3a618ec4723c3eef2eb785ffba0d0538cf43f8f235e7b3b34220f',
    url: `${HF}/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-medium-q5_0.bin`,
  },
  small: {
    file: 'ggml-small-q5_1.bin',
    bytes: 190_085_487,
    sha256: 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb',
    url: `${HF}/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small-q5_1.bin`,
  },
};

const VAD_MODEL: ModelFile = {
  file: 'ggml-silero-v6.2.0.bin',
  bytes: 885_098,
  sha256: '2aa269b785eeb53a82983a20501ddf7c1d9c48e33ab63a41391ac6c9f7fb6987',
  url: `${HF}/ggml-org/whisper-vad/resolve/9ffd54a1e1ee413ddf265af9913beaf518d1639b/ggml-silero-v6.2.0.bin`,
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

  prepare(model: string, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    return this.prepareWith([modelFile(model)], onProgress, signal);
  }

  missing(model: string): Promise<number> {
    return this.missingWith([modelFile(model)]);
  }

  /** O que falta de `files` e do VAD, que o `prepareWith` baixa junto. */
  missingWith(files: readonly ModelFile[]): Promise<number> {
    return missingBytes(this.modelsDir, [...files, VAD_MODEL]);
  }

  /** Confere o whisper.cpp e baixa o VAD junto com `files`, num progresso só: o Parakeet usa o VAD daqui. */
  async prepareWith(files: readonly ModelFile[], onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    if (!existsSync(join(this.binDir, 'whisper-cli.exe')))
      throw new Error(`O whisper.cpp não está em ${this.binDir}. Rode "npm run fetch:whisper" ou reinstale o Lintel.`);
    await ensureModels(this.modelsDir, [...files, VAD_MODEL], onProgress, signal);
  }

  async speech(wavPath: string, signal: AbortSignal): Promise<Span[]> {
    if (await silentTrack(wavPath, signal)) return [];
    // O VAD é 2 s de um núcleo e sai igual com uma thread. Ele pode rodar ao lado do Whisper da outra
    // trilha: em prioridade baixa e com 4 threads, ficava minutos esperando a vez.
    const { stdout, stderr } = await this.run(
      'whisper-vad-speech-segments.exe',
      ['-vm', join(this.modelsDir, VAD_MODEL.file), '-f', wavPath, '-np', '-t', '1'],
      signal,
      { lowPriority: false },
    );
    return parseVadOutput(`${stdout}\n${stderr}`);
  }

  async transcribe(
    wavPath: string,
    window: Span,
    options: { model: string; prompt?: string; threads?: number },
    signal: AbortSignal,
  ): Promise<Word[]> {
    const dir = await mkdtemp(join(tmpdir(), 'lintel-whisper-'));
    try {
      const clip = join(dir, 'janela.wav');
      signal.throwIfAborted();
      const hasClip = await cutWav(wavPath, clip, window, true);
      if (!hasClip) return [];
      const args = [
        '-m', join(this.modelsDir, modelFile(options.model).file),
        '-f', clip,
        '-l', 'pt', // Nunca deixar o Whisper adivinhar o idioma (fase 3a).
        '--vad', '-vm', join(this.modelsDir, VAD_MODEL.file),
        '-ml', '1', '-sow', // Uma palavra por item, para os tempos por palavra.
        '-oj', '-of', join(dir, 'saida'),
        '-t', String(options.threads ?? threads()),
        '-np',
      ];
      // Sem o texto anterior como contexto: com ele o Whisper às vezes pula uma frase inteira, conforme
      // onde caem os blocos de 30 s, e decodifica mais devagar. Mediu 23% mais rápido e menos erro. O
      // whisper.cpp corta o prompt inicial pelo mesmo limite, então com prompt o contexto fica.
      if (options.prompt) args.push('--prompt', options.prompt);
      else args.push('-mc', '0');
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

  private run(exe: string, args: string[], signal: AbortSignal, { lowPriority = true } = {}): Promise<{ stdout: string; stderr: string }> {
    return new Promise((resolve, reject) => {
      const child = spawn(join(this.binDir, exe), args, { cwd: this.binDir, windowsHide: true, signal });
      if (child.pid && lowPriority) {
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
export function threads(): number {
  return Math.max(1, Math.min(8, availableParallelism() - 1));
}

function modelFile(model: string): ModelFile {
  const file = WHISPER_MODELS[model];
  if (!file) throw new Error(`Modelo do Whisper desconhecido: ${model}`);
  return file;
}

/** Uma trilha muda não precisa abrir o Silero. Qualquer byte de PCM não nulo mantém o VAD. */
async function silentTrack(path: string, signal: AbortSignal): Promise<boolean> {
  signal.throwIfAborted();
  const input = await open(path, 'r');
  try {
    const block = Buffer.allocUnsafe(64 * 1024);
    const zeros = Buffer.alloc(block.length);
    let offset = WAV_HEADER_BYTES;
    for (;;) {
      signal.throwIfAborted();
      const { bytesRead } = await input.read(block, 0, block.length, offset);
      if (!bytesRead) return offset > WAV_HEADER_BYTES;
      if (!block.subarray(0, bytesRead).equals(zeros.subarray(0, bytesRead))) return false;
      offset += bytesRead;
    }
  } finally {
    await input.close();
  }
}

/** Recorta o WAV. Só a transcrição pode pular silêncio digital, nunca o benchmark. */
async function cutWav(source: string, target: string, window: Span, skipSilence = false): Promise<boolean> {
  const input = await open(source, 'r');
  try {
    const { size } = await input.stat();
    const start = WAV_HEADER_BYTES + Math.floor(window.startMs) * BYTES_PER_MS;
    const length = Math.max(0, Math.min(Math.ceil(window.endMs - window.startMs) * BYTES_PER_MS, size - start));
    const data = Buffer.alloc(length);
    let read = 0;
    while (read < length) {
      const { bytesRead } = await input.read(data, read, length - read, start + read);
      if (!bytesRead) break;
      read += bytesRead;
    }
    const complete = length > 0 && read === length;
    if (skipSilence && complete && data.every((byte) => byte === 0)) return false;
    const output = await open(target, 'w');
    try {
      await output.write(wavHeader(length));
      await output.write(data);
      return true;
    } finally {
      await output.close();
    }
  } finally {
    await input.close();
  }
}
