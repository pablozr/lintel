import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { packSpans, type Diarization } from '../domain/speakers';
import type { DiarizeOptions, Diarizer } from '../ports';
import type { DiarizeJob } from './diarize-worker';
import { runJobWorker } from './job-worker';
import { ensureModels, missingBytes, type ModelFile } from './model-files';

/** A segmentação do pyannote 3.0 em ONNX, sem Python e sem aceitar termos no Hugging Face (ADR-0015). */
export const SEGMENTATION: ModelFile = {
  file: 'pyannote-segmentation-3.0.onnx',
  bytes: 5_992_913,
  sha256: '220ad67ca923bef2fa91f2390c786097bf305bceb5e261d4af67b38e938e1079',
  url: 'https://huggingface.co/csukuangfj/sherpa-onnx-pyannote-segmentation-3-0/resolve/9403a6902bb58e3d5ae8c7e77c3422de279db2e0/model.onnx',
};

/**
 * O embedding de falante, o TitaNet small da NVIDIA (ADR-0028). No lugar do ERes2Net: quase o mesmo DER
 * no AMI (20,6% contra 20,1% com o limiar 0,9), menos erro em pt-BR no Certas Palavras (EER 11,2%
 * contra 13,9%) e um terço do tempo.
 */
export const EMBEDDING: ModelFile = {
  file: 'nemo_en_titanet_small.onnx',
  bytes: 40_257_283,
  sha256: 'ad4a1802485d8b34c722d2a9d04249662f2ece5d28a7a039063ca22f515a789e',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/nemo_en_titanet_small.onnx',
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
 * número de pessoas. 0,8 e 1,0 já pioram: 36% e 21%. Com o TitaNet (ADR-0028), 0,8, 0,9 e 1,0 dão 21,9%,
 * 20,6% e 21,0%, mas o 0,8 já parte uma reunião de 4 em 7 falantes.
 */
export const CLUSTER_THRESHOLD = 0.9;

/**
 * A diarização do sherpa-onnx num `utilityProcess` de prioridade baixa (ADR-0015): o addon nativo
 * cai sozinho, sem levar o main, e o processo é começado de novo.
 */
export class SherpaDiarizer implements Diarizer {
  /** O nome do arquivo do embedding, sem o `.onnx`. */
  readonly model: string;

  /**
   * `workerPath`: o `diarize-worker.js` que o build põe ao lado do main. `embedding`: outro modelo
   * de falante, só para o `bench-pipeline` comparar.
   */
  constructor(
    private readonly workerPath: string,
    private readonly modelsDir: string,
    private readonly embedding: ModelFile = EMBEDDING,
  ) {
    this.model = embedding.file.replace(/\.onnx$/, '');
  }

  missing(options: { denoise: boolean }): Promise<number> {
    return missingBytes(this.modelsDir, this.models(options));
  }

  prepare(options: { denoise: boolean }, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    return ensureModels(this.modelsDir, this.models(options), onProgress, signal);
  }

  private models({ denoise }: { denoise: boolean }): ModelFile[] {
    return denoise ? [SEGMENTATION, this.embedding, DENOISER] : [SEGMENTATION, this.embedding];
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
