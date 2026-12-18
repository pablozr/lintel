import { basename } from 'node:path';
import type { Span, Word } from '../domain/transcript';
import type { Transcriber } from '../ports';

export interface FakeTranscriberOptions {
  /** As falas que o VAD "acha" em cada trilha. Padrão: o primeiro segundo. */
  speech?: (wavPath: string) => Span[];
  /** As palavras de uma janela. Padrão: uma palavra por janela, com o nome da trilha. */
  words?: (wavPath: string, window: Span) => Word[];
  /** Quantos passos de download o `prepare` finge. Padrão: nenhum, como com o modelo já baixado. */
  downloadSteps?: number;
}

/** Whisper de mentira para os testes e o smoke: não baixa nada e devolve palavras previsíveis. */
export class FakeTranscriber implements Transcriber {
  readonly windows: Span[] = [];

  constructor(private readonly options: FakeTranscriberOptions = {}) {}

  async prepare(_model: string, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    const steps = this.options.downloadSteps ?? 0;
    for (let i = 1; i <= steps; i++) {
      signal.throwIfAborted();
      onProgress(i / steps);
    }
  }

  async speech(wavPath: string, signal: AbortSignal): Promise<Span[]> {
    signal.throwIfAborted();
    return this.options.speech?.(wavPath) ?? [{ startMs: 0, endMs: 1_000 }];
  }

  async transcribe(wavPath: string, window: Span, _options: { model: string }, signal: AbortSignal): Promise<Word[]> {
    signal.throwIfAborted();
    this.windows.push(window);
    const words = this.options.words?.(wavPath, window);
    return words ?? [{ startMs: window.startMs, endMs: window.startMs + 400, text: ` ${basename(wavPath, '.wav')}.` }];
  }
}
