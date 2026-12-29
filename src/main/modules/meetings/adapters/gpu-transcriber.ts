import { join } from 'node:path';
import { FINAL_MODEL } from '../domain/benchmark';
import { writeNumbersAsDigits } from '../domain/spoken-numbers';
import type { Span, Word } from '../domain/transcript';
import type { Transcriber, TranscriptionSession, TranscriptionSessionOptions } from '../ports';
import { discardDerived, exists, writeDerived } from './derived-model';
import { ENCODER_CUT, ENCODER_INPUTS } from './gpu-batches';
import { giveUpOnGpu, gpuRun, type GpuState } from './gpu-run';
import type { GpuParakeetJob, GpuParakeetResult } from './gpu-parakeet-worker';
import { createJobWorker } from './job-worker';
import { ensureModels, missingBytes, type ModelFile } from './model-files';
import { splitModel, withFixedInputs } from './onnx-edit';

const FP16 = 'https://huggingface.co/dmvieira/parakeet-tdt-0.6b-v3-ptBR-TAGARELA-fp16-onnx/resolve/ee06d8f0fc3bc050bf34ef665f54849c0a7251d8';
const INT8 = 'https://huggingface.co/alefiury/parakeet-tdt-0.6b-v3-ptBR-TAGARELA-onnx/resolve/6235416f71c11eeaf81c534c9a78b1ebd38ecdb9';

/**
 * O Parakeet v3 afinado em português do Brasil (TAGARELA, CC-BY-4.0), com o encoder em FP16 (ADR-0039).
 * Fica numa pasta própria: o grafo aponta para os pesos pelo nome `encoder-model.onnx.data`.
 */
const MODELS = {
  graph: {
    file: 'encoder-model.onnx',
    bytes: 21_366_910,
    sha256: '091a1bb8bbfab0e2ba3beb10adfb08ff95a4f24dc5644ed95049f464a4bc2de6',
    url: `${FP16}/encoder-model.onnx`,
  },
  weights: {
    file: 'encoder-model.onnx.data',
    bytes: 1_217_707_520,
    sha256: '3580699202d45a0d101ed1a849b6ed28a7495a4b6704ef349624b4d141b78b11',
    url: `${FP16}/encoder-model.onnx.data`,
  },
  mel: {
    file: 'nemo128.onnx',
    bytes: 139_764,
    sha256: 'a9fde1486ebfcc08f328d75ad4610c67835fea58c73ba57e3209a6f6cf019e9f',
    url: `${FP16}/nemo128.onnx`,
  },
  tokens: {
    file: 'vocab.txt',
    bytes: 93_939,
    sha256: 'd58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d',
    url: `${FP16}/vocab.txt`,
  },
  decoderJoint: {
    file: 'decoder_joint-model.int8.onnx',
    bytes: 18_309_470,
    sha256: 'f898366fa233e2e9a1471d31ae4b8423500f6d2a8471798c7a48a23d648a3e0f',
    url: `${INT8}/decoder_joint-model.int8.onnx`,
  },
} satisfies Record<string, ModelFile>;
const FILES = Object.values(MODELS);
const FOLDER = 'parakeet-ptbr-gpu';
/** As metades do encoder, com as entradas em tamanho fixo, feitas nesta máquina a partir do baixado. */
const ENCODER_HALVES = ['encoder-4x1030-1.onnx', 'encoder-4x1030-2.onnx'] as const;

/** Abrir o encoder leva 2 s numa RTX 3060. Uma janela tem no máximo 10 min de áudio. */
const TIMEOUT_MS = 120_000;
const TEXT_THREADS = 2;

/**
 * A passada final na placa de vídeo quando a opção está ligada (ADR-0039), sobre o transcritor da CPU.
 * Qualquer falha da placa devolve a janela para a CPU, e a reunião termina do mesmo jeito.
 */
export class GpuTranscriber implements Transcriber {
  private readonly dir: string;
  private readonly halves: readonly [string, string];

  constructor(
    private readonly cpu: Transcriber,
    private readonly workerPath: string,
    modelsDir: string,
    private readonly state: GpuState,
  ) {
    this.dir = join(modelsDir, FOLDER);
    this.halves = [join(this.dir, ENCODER_HALVES[0]), join(this.dir, ENCODER_HALVES[1])];
  }

  /** O modelo da CPU conta junto: é para ele que a transcrição volta. */
  async missing(model: string): Promise<number> {
    const cpu = await this.cpu.missing(model);
    return this.serves(model) ? cpu + (await missingBytes(this.dir, FILES)) : cpu;
  }

  /** Quanto falta baixar só para a placa, mesmo com a opção desligada: é o tamanho que a oferta mostra. */
  missingOnCard(): Promise<number> {
    return missingBytes(this.dir, FILES);
  }

  async prepare(model: string, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    if (!this.serves(model)) return this.cpu.prepare(model, onProgress, signal);
    const [cpu, gpu] = [await this.cpu.missing(model), await missingBytes(this.dir, FILES)];
    const share = cpu / (cpu + gpu || 1);
    await this.cpu.prepare(model, (fraction) => onProgress(fraction * share), signal);
    // Os modelos da CPU já estão prontos: sem rede ou sem disco para os da placa, a reunião segue neles.
    try {
      await ensureModels(this.dir, FILES, (fraction) => onProgress(share + fraction * (1 - share)), signal);
      for (const [half, path] of this.halves.entries()) {
        await writeDerived(join(this.dir, MODELS.graph.file), path, (graph) => splitModel(withFixedInputs(graph, ENCODER_INPUTS), ENCODER_CUT)[half]!);
      }
    } catch (error) {
      giveUpOnGpu(this.state, signal, error);
    }
  }

  async prepareVad(signal: AbortSignal): Promise<void> {
    await this.cpu.prepareVad?.(signal);
  }

  speech(wavPath: string, signal: AbortSignal): Promise<Span[]> {
    return this.cpu.speech(wavPath, signal);
  }

  transcribe(...args: Parameters<Transcriber['transcribe']>): Promise<Word[]> {
    return this.cpu.transcribe(...args);
  }

  measure(...args: Parameters<Transcriber['measure']>): Promise<number> {
    return this.cpu.measure(...args);
  }

  openSession(options: TranscriptionSessionOptions, signal: AbortSignal): TranscriptionSession | undefined {
    const cpu = this.cpu.openSession?.(options, signal);
    // O vocabulário do projeto só existe na busca da CPU (ADR-0035).
    if (!cpu || !this.serves(options.model) || options.vocabulary.length || this.state.onBattery()) return cpu;
    const worker = createJobWorker<GpuParakeetJob, GpuParakeetResult>(
      this.workerPath,
      { name: 'A transcrição na placa', service: 'transcrição (placa de vídeo)', attempts: 1 },
      signal,
    );
    let opened: Promise<unknown> | undefined;
    const open = () =>
      (opened ??= worker.run({
        kind: 'abrir',
        encoder: this.halves,
        mel: join(this.dir, MODELS.mel.file),
        decoderJoint: join(this.dir, MODELS.decoderJoint.file),
        tokens: join(this.dir, MODELS.tokens.file),
        threads: TEXT_THREADS,
      }));
    // Com os modelos já no disco, a placa abre o encoder enquanto o VAD ainda planeja as janelas.
    void this.installed().then((ready) => {
      if (ready && !signal.aborted && !this.state.broken) open().catch(() => {});
    });
    return {
      transcribe: (wavPath, window, speech, threads) =>
        gpuRun({
          state: this.state,
          signal,
          timeoutMs: TIMEOUT_MS,
          onGpu: async () => {
            await open();
            const { startMs, endMs } = window;
            const { words } = await worker.run({ kind: 'transcrever', wavPath, window: { startMs, endMs }, speech });
            return writeNumbersAsDigits(words);
          },
          release: () => {
            worker.stop();
            void discardDerived(this.halves);
          },
          onCpu: () => cpu.transcribe(wavPath, window, speech, threads),
        }),
      close: async () => {
        await Promise.all([worker.close(), cpu.close()]);
      },
    };
  }

  private serves(model: string): boolean {
    return model === FINAL_MODEL && this.state.enabled() && !this.state.broken;
  }

  private async installed(): Promise<boolean> {
    const [missing, ...halves] = await Promise.all([missingBytes(this.dir, FILES), ...this.halves.map(exists)]);
    return missing === 0 && halves.every(Boolean);
  }
}
