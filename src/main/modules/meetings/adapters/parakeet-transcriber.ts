import { join } from 'node:path';
import { FINAL_MODEL } from '../domain/benchmark';
import type { Span, Word } from '../domain/transcript';
import type { Transcriber } from '../ports';
import { createJobWorker } from './job-worker';
import type { ModelFile } from './model-files';
import type { ParakeetJob } from './parakeet-worker';
import { threads, type WhisperTranscriber } from './whisper-transcriber';

const REPO = 'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/47ae16ffe8296c615b38407145d645adf5f9e8c0';

/** O Parakeet TDT 0.6b v3 em int8, do sherpa-onnx (ADR-0026). Hashes do LFS do Hugging Face. */
const PARAKEET = {
  encoder: {
    file: 'parakeet-tdt-0.6b-v3-encoder.int8.onnx',
    bytes: 653_312_901,
    sha256: '269c3819b33395c9a85b68afa6378d76cb52ccb2f38cb9e657285c23e0a1ebe8',
    url: `${REPO}/encoder.int8.onnx`,
  },
  decoder: {
    file: 'parakeet-tdt-0.6b-v3-decoder.int8.onnx',
    bytes: 11_845_274,
    sha256: '0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5',
    url: `${REPO}/decoder.int8.onnx`,
  },
  joiner: {
    file: 'parakeet-tdt-0.6b-v3-joiner.int8.onnx',
    bytes: 6_355_277,
    sha256: 'cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98',
    url: `${REPO}/joiner.int8.onnx`,
  },
  tokens: {
    file: 'parakeet-tdt-0.6b-v3-tokens.txt',
    bytes: 93_939,
    sha256: 'd58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d',
    url: `${REPO}/tokens.txt`,
  },
} satisfies Record<string, ModelFile>;

/**
 * A passada final com o Parakeet num `utilityProcess` (ADR-0026). O VAD, o rascunho ao vivo e os
 * modelos do Whisper de checkpoints antigos continuam no whisper.cpp.
 */
export class ParakeetTranscriber implements Transcriber {
  /** `workerPath`: o `parakeet-worker.js` que o build põe ao lado do main. */
  constructor(
    private readonly whisper: WhisperTranscriber,
    private readonly workerPath: string,
    private readonly modelsDir: string,
  ) {}

  missing(model: string): Promise<number> {
    return model === FINAL_MODEL ? this.whisper.missingWith(Object.values(PARAKEET)) : this.whisper.missing(model);
  }

  prepare(model: string, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    if (model !== FINAL_MODEL) return this.whisper.prepare(model, onProgress, signal);
    return this.whisper.prepareWith(Object.values(PARAKEET), onProgress, signal);
  }

  speech(wavPath: string, signal: AbortSignal): Promise<Span[]> {
    return this.whisper.speech(wavPath, signal);
  }

  async transcribe(
    wavPath: string,
    window: Span,
    options: { model: string; prompt?: string; speech?: Span[]; threads?: number; vocabulary?: readonly string[] },
    signal: AbortSignal,
  ): Promise<Word[]> {
    if (options.model !== FINAL_MODEL) return this.whisper.transcribe(wavPath, window, options, signal);
    return (await this.run(wavPath, window, options.speech ?? [], options.threads ?? threads(), options.vocabulary ?? [], signal)).words;
  }

  async measure(wavPath: string, window: Span, model: string, signal: AbortSignal): Promise<number> {
    if (model !== FINAL_MODEL) return this.whisper.measure(wavPath, window, model, signal);
    return (await this.run(wavPath, window, [], threads(), [], signal)).decodeMs;
  }

  openSession(options: { model: string; threads: number; vocabulary: readonly string[] }, signal: AbortSignal) {
    if (options.model !== FINAL_MODEL) return undefined;
    const worker = this.worker(signal);
    return {
      transcribe: async (path: string, window: Span, speech: Span[]) =>
        (await worker.run(this.job(path, window, speech, options.threads, options.vocabulary))).words,
      close: worker.close,
    };
  }

  private worker(signal: AbortSignal) {
    return createJobWorker<ParakeetJob, { words: Word[]; decodeMs: number }>(
      this.workerPath,
      { name: 'A transcrição', service: 'transcrição' },
      signal,
    );
  }

  private async run(wavPath: string, window: Span, speech: Span[], threadCount: number, vocabulary: readonly string[], signal: AbortSignal) {
    const worker = this.worker(signal);
    try {
      return await worker.run(this.job(wavPath, window, speech, threadCount, vocabulary));
    } finally {
      await worker.close();
    }
  }

  private job(wavPath: string, window: Span, speech: Span[], threadCount: number, vocabulary: readonly string[]): ParakeetJob {
    const path = (file: ModelFile) => join(this.modelsDir, file.file);
    return {
      wavPath,
      window: { startMs: window.startMs, endMs: window.endMs },
      speech,
      encoder: path(PARAKEET.encoder),
      decoder: path(PARAKEET.decoder),
      joiner: path(PARAKEET.joiner),
      tokens: path(PARAKEET.tokens),
      threads: threadCount,
      vocabulary: [...vocabulary],
    };
  }
}
