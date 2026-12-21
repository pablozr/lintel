import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { packSpans, type Diarization } from '../domain/speakers';
import type { DiarizeOptions, Diarizer } from '../ports';
import type { DiarizeJob } from './diarize-worker';
import { runJobWorker } from './job-worker';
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

/**
 * O limiar de distância do clustering quando não se sabe quantas pessoas falam (guia de diarização).
 * Medido no AMI (5 reuniões reais de 4 pessoas, 10 min cada): com 0,5 cada reunião virava de 16 a 45
 * falantes e o DER ia a 61%; com 0,9 saem de 3 a 6 e o DER fica em 20%, o mesmo de quando se informa o
 * número de pessoas. 0,8 e 1,0 já pioram: 36% e 21%.
 */
const CLUSTER_THRESHOLD = 0.9;

/**
 * A diarização do sherpa-onnx num `utilityProcess` de prioridade baixa (ADR-0015): o addon nativo
 * cai sozinho, sem levar o main, e o processo é começado de novo.
 */
export class SherpaDiarizer implements Diarizer {
  /**
   * `workerPath`: o `diarize-worker.js` que o build põe ao lado do main. `embedding`: outro modelo
   * de falante, só para o `bench-pipeline` comparar.
   */
  constructor(
    private readonly workerPath: string,
    private readonly modelsDir: string,
    private readonly embedding: ModelFile = EMBEDDING,
  ) {}

  prepare(options: { denoise: boolean }, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    const models = options.denoise ? [SEGMENTATION, this.embedding, DENOISER] : [SEGMENTATION, this.embedding];
    return ensureModels(this.modelsDir, models, onProgress, signal);
  }

  async diarize(wavPath: string, options: DiarizeOptions, signal: AbortSignal): Promise<Diarization> {
    const job: DiarizeJob = {
      wavPath,
      packed: packSpans(options.speech),
      numClusters: options.speakers ?? -1,
      threshold: CLUSTER_THRESHOLD,
      segmentationModel: join(this.modelsDir, SEGMENTATION.file),
      embeddingModel: join(this.modelsDir, this.embedding.file),
      denoiseModel: options.denoise ? join(this.modelsDir, DENOISER.file) : null,
      threads: options.threads ?? Math.max(1, Math.min(4, availableParallelism() - 1)),
    };
    return runJobWorker<DiarizeJob, Diarization>(this.workerPath, { name: 'A separação de falantes', service: 'separação de falantes' }, job, signal);
  }
}
