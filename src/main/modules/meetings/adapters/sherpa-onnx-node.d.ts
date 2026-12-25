// Só o pedaço do sherpa-onnx-node que a diarização, a redução de ruído e o Parakeet usam: o pacote não traz tipos.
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

  export interface OfflineStream {
    acceptWaveform(wave: { sampleRate: number; samples: Float32Array }): void;
  }

  export interface OfflineRecognizerResult {
    text: string;
    tokens: string[];
    /** Início de cada token, em segundos desde o começo do áudio. */
    timestamps: number[];
    durations?: number[];
  }

  export class OfflineRecognizer {
    constructor(config: {
      featConfig: { sampleRate: number; featureDim: number };
      modelConfig: {
        transducer: { encoder: string; decoder: string; joiner: string };
        tokens: string;
        numThreads?: number;
        provider?: string;
        debug?: number;
        modelType?: string;
      };
      decodingMethod?: string;
      /** Quantas hipóteses o `modified_beam_search` leva adiante. */
      maxActivePaths?: number;
    });
    /** `hotwords`: `▁S A P :3/▁Pro t he us :3`, com os tokens do modelo. Só vale com `modified_beam_search`. */
    createStream(hotwords?: string): OfflineStream;
    decode(stream: OfflineStream): void;
    getResult(stream: OfflineStream): OfflineRecognizerResult;
  }

  export class OfflineSpeechDenoiser {
    constructor(config: { model: { gtcrn: { model: string }; numThreads?: number } });
    readonly sampleRate: number;
    run(audio: { samples: Float32Array; sampleRate: number; enableExternalBuffer?: boolean }): { samples: Float32Array; sampleRate: number };
  }
}
