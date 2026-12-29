import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { packSpans, type Diarization } from '../domain/speakers';
import type { DiarizationSession, DiarizeOptions, Diarizer } from '../ports';
import { discardDerived, exists, writeDerived } from './derived-model';
import { giveUpOnGpu, gpuRun, type GpuState } from './gpu-run';
import { VOICE_BATCHES } from './gpu-batches';
import type { GpuDiarizeJob } from './gpu-diarize-worker';
import { createJobWorker } from './job-worker';
import { withFixedInputs, withMaskedConvolutions } from './onnx-edit';
import { CLUSTER_THRESHOLD, EMBEDDING, SEGMENTATION, type SherpaDiarizer } from './sherpa-diarizer';

const TIMEOUT_MS = 120_000;
/** Com 6 threads a segmentação de 6 min leva 2,5 s; mais que isso não rende, e o PC precisa de folga. */
const MAX_SEGMENT_THREADS = 6;

const voicesFile = ({ rows, frames }: { rows: number; frames: number }) => `nemo_en_titanet_small-${rows}x${frames}.onnx`;

/** O modelo de voz com o lote em tamanho fixo, feito nesta máquina a partir do da CPU. Devolve o caminho. */
export async function prepareVoices(modelsDir: string, batch: (typeof VOICE_BATCHES)[number]): Promise<string> {
  const path = join(modelsDir, voicesFile(batch));
  const sizes = { audio_signal: [batch.rows, 80, batch.frames], length: [batch.rows] };
  await writeDerived(join(modelsDir, EMBEDDING.file), path, (model) => withFixedInputs(withMaskedConvolutions(model), sizes));
  return path;
}

/**
 * A separação de falantes com o embedding na placa de vídeo quando a opção está ligada (ADR-0039), sobre
 * a da CPU. O modelo de voz é o mesmo, com o mesmo resultado: as vozes salvas continuam valendo.
 */
export class GpuDiarizer implements Diarizer {
  readonly model: string;

  constructor(
    private readonly cpu: SherpaDiarizer,
    private readonly workerPath: string,
    private readonly modelsDir: string,
    private readonly state: GpuState,
  ) {
    this.model = cpu.model;
  }

  missing(options: { denoise: boolean }): Promise<number> {
    return this.cpu.missing(options);
  }

  /** Os modelos são os da CPU. Os da placa saem deles, nesta máquina. */
  async prepare(options: { denoise: boolean }, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    await this.cpu.prepare(options, onProgress, signal);
    if (!this.usable()) return;
    try {
      for (const batch of VOICE_BATCHES) await prepareVoices(this.modelsDir, batch);
    } catch (error) {
      giveUpOnGpu(this.state, signal, error);
    }
  }

  async diarize(wavPath: string, options: DiarizeOptions, signal: AbortSignal): Promise<Diarization> {
    const session = this.openSession(signal);
    if (!session) return this.cpu.diarize(wavPath, options, signal);
    try {
      return await session.diarize(wavPath, options);
    } finally {
      await session.close();
    }
  }

  openSession(signal: AbortSignal): DiarizationSession | undefined {
    if (!this.usable() || this.state.onBattery()) return undefined;
    const worker = createJobWorker<GpuDiarizeJob, Diarization>(
      this.workerPath,
      { name: 'A separação de falantes na placa', service: 'separação de falantes (placa de vídeo)', attempts: 1 },
      signal,
    );
    let opened: Promise<unknown> | undefined;
    const open = () =>
      (opened ??= worker.run({
        kind: 'abrir',
        segmentation: this.path(SEGMENTATION.file),
        voices: VOICE_BATCHES.map((batch) => this.path(voicesFile(batch))),
        originalVoices: this.path(EMBEDDING.file),
        threads: Math.max(1, Math.min(MAX_SEGMENT_THREADS, Math.floor(availableParallelism() / 2))),
      }));
    void this.installed().then((ready) => {
      if (ready && !signal.aborted && !this.state.broken) open().catch(() => {});
    });
    return {
      diarize: (wavPath, options) => {
        const onCpu = () => this.cpu.diarize(wavPath, options, signal);
        // A redução de ruído só existe no sherpa-onnx.
        if (options.denoise) return onCpu();
        return gpuRun({
          state: this.state,
          signal,
          timeoutMs: TIMEOUT_MS,
          onGpu: async () => {
            await open();
            return worker.run({ kind: 'separar', wavPath, packed: packSpans(options.speech), numClusters: options.speakers ?? -1, threshold: CLUSTER_THRESHOLD });
          },
          release: () => {
            worker.stop();
            void discardDerived(VOICE_BATCHES.map((batch) => this.path(voicesFile(batch))));
          },
          onCpu,
        });
      },
      // Depois dos falantes só falta gravar a ata: nada disputa a memória, e esperar a saída custaria 0,1 s.
      close: async () => worker.stop(),
    };
  }

  private usable(): boolean {
    return this.state.enabled() && !this.state.broken;
  }

  private path(file: string): string {
    return join(this.modelsDir, file);
  }

  private async installed(): Promise<boolean> {
    const files = [SEGMENTATION.file, EMBEDDING.file, ...VOICE_BATCHES.map(voicesFile)];
    return (await Promise.all(files.map((file) => exists(this.path(file))))).every(Boolean);
  }
}
