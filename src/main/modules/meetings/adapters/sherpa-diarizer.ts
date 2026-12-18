import { availableParallelism, constants, setPriority } from 'node:os';
import { join } from 'node:path';
import { utilityProcess } from 'electron';
import { packSpans, type Diarization } from '../domain/speakers';
import type { DiarizeOptions, Diarizer } from '../ports';
import type { DiarizeJob, DiarizeMessage } from './diarize-worker';
import { ensureModels, type ModelFile } from './model-files';

/** A segmentação do pyannote 3.0 em ONNX, sem Python e sem aceitar termos no Hugging Face (ADR-0015). */
const SEGMENTATION: ModelFile = {
  file: 'pyannote-segmentation-3.0.onnx',
  bytes: 5_992_913,
  sha256: '220ad67ca923bef2fa91f2390c786097bf305bceb5e261d4af67b38e938e1079',
  url: 'https://huggingface.co/csukuangfj/sherpa-onnx-pyannote-segmentation-3-0/resolve/main/model.onnx',
};

/** O embedding de falante do 3D-Speaker (ERes2Net). O eval da 3b pode trocar pelo TitaNet. */
const EMBEDDING: ModelFile = {
  file: '3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx',
  bytes: 39_593_762,
  sha256: 'f1ee61be04000b50392a63442e5dd9feaea7e81dddd494d3647cf1c3d88a1498',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx',
};

/** A redução de ruído do sherpa-onnx (GTCRN), baixada só quando ligada nas configurações (fase 3b). */
const DENOISER: ModelFile = {
  file: 'gtcrn_simple.onnx',
  bytes: 535_638,
  sha256: 'e77603ac0c23dac3227dd2d7135b3a585cbee2679048aecfa886657d3ae1b534',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/speech-enhancement-models/gtcrn_simple.onnx',
};

/** O limiar de distância do clustering quando não se sabe quantas pessoas falam (guia de diarização). */
const CLUSTER_THRESHOLD = 0.5;
/** Um processo que cai no meio é começado de novo até este número de vezes antes de o job falhar. */
const MAX_ATTEMPTS = 3;

/**
 * A diarização do sherpa-onnx num `utilityProcess` de prioridade baixa (ADR-0015): o addon nativo
 * cai sozinho, sem levar o main, e o processo é começado de novo.
 */
export class SherpaDiarizer implements Diarizer {
  /** `workerPath`: o `diarize-worker.js` que o build põe ao lado do main. */
  constructor(
    private readonly workerPath: string,
    private readonly modelsDir: string,
  ) {}

  prepare(options: { denoise: boolean }, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    const models = options.denoise ? [SEGMENTATION, EMBEDDING, DENOISER] : [SEGMENTATION, EMBEDDING];
    return ensureModels(this.modelsDir, models, onProgress, signal);
  }

  async diarize(wavPath: string, options: DiarizeOptions, signal: AbortSignal): Promise<Diarization> {
    const job: DiarizeJob = {
      wavPath,
      packed: packSpans(options.speech),
      numClusters: options.speakers ?? -1,
      threshold: CLUSTER_THRESHOLD,
      segmentationModel: join(this.modelsDir, SEGMENTATION.file),
      embeddingModel: join(this.modelsDir, EMBEDDING.file),
      denoiseModel: options.denoise ? join(this.modelsDir, DENOISER.file) : null,
      threads: Math.max(1, Math.min(4, availableParallelism() - 1)),
    };
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.run(job, signal);
      } catch (error) {
        if (!(error instanceof WorkerCrash) || attempt >= MAX_ATTEMPTS) throw error;
        console.error(`Diarização: o processo caiu (tentativa ${attempt} de ${MAX_ATTEMPTS}). Começando de novo.`);
      }
    }
  }

  private run(job: DiarizeJob, signal: AbortSignal): Promise<Diarization> {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const child = utilityProcess.fork(this.workerPath, [], { serviceName: 'Lintel: separação de falantes', stdio: 'ignore' });
      let settled = false;
      const finish = (result: Diarization | Error) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', abort);
        child.kill();
        if (result instanceof Error) reject(result);
        else resolve(result);
      };
      const abort = () => finish(signal.reason instanceof Error ? signal.reason : new Error('Cancelado.'));
      signal.addEventListener('abort', abort, { once: true });
      child.once('spawn', () => {
        try {
          if (child.pid) setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
        } catch {
          // Sem permissão para baixar a prioridade: segue na normal.
        }
        child.postMessage(job);
      });
      child.on('message', (message: DiarizeMessage) => {
        if ('done' in message) finish(message.done);
        else finish(new Error(`A separação de falantes falhou: ${message.error}`));
      });
      child.once('exit', (code) => finish(new WorkerCrash(code)));
    });
  }
}

/** O processo saiu sem responder: o addon caiu ou alguém o matou. Vale começar de novo. */
class WorkerCrash extends Error {
  constructor(code: number) {
    super(`A separação de falantes parou no meio (código ${code}).`);
  }
}
