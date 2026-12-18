// Só o pedaço do sherpa-onnx-node que a diarização e a redução de ruído usam: o pacote não traz tipos.
declare module 'sherpa-onnx-node' {
  export interface DiarizationSegment {
    /** Segundos. */
    start: number;
    end: number;
    speaker: number;
  }

  export class OfflineSpeakerDiarization {
    constructor(config: {
      segmentation: { pyannote: { model: string }; numThreads?: number };
      embedding: { model: string; numThreads?: number };
      clustering: { numClusters: number; threshold: number };
      minDurationOn?: number;
      minDurationOff?: number;
    });
    readonly sampleRate: number;
    process(samples: Float32Array): DiarizationSegment[];
  }

  export interface EmbeddingStream {
    acceptWaveform(wave: { sampleRate: number; samples: Float32Array }): void;
    inputFinished(): void;
  }

  export class SpeakerEmbeddingExtractor {
    constructor(config: { model: string; numThreads?: number });
    readonly dim: number;
    createStream(): EmbeddingStream;
    isReady(stream: EmbeddingStream): boolean;
    /** No Electron, `enableExternalBuffer` precisa ser false: o V8 dele recusa buffer externo. */
    compute(stream: EmbeddingStream, enableExternalBuffer?: boolean): Float32Array;
  }

  export class OfflineSpeechDenoiser {
    constructor(config: { model: { gtcrn: { model: string }; numThreads?: number } });
    readonly sampleRate: number;
    run(audio: { samples: Float32Array; sampleRate: number; enableExternalBuffer?: boolean }): { samples: Float32Array; sampleRate: number };
  }
}
