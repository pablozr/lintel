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
  /** Quantos bytes o `missing` diz que faltam, até o `prepare` do modelo. Padrão: nenhum. */
  missingBytes?: number;
  /** Quanto cada passo de download demora. Padrão: nada. */
  stepMs?: number;
  /** O fator de tempo real de cada modelo no benchmark. Padrão: uma máquina em que o ao vivo não liga. */
  rtf?: Record<string, number>;
}

/** Whisper de mentira para os testes e o smoke: não baixa nada e devolve palavras previsíveis. */
export class FakeTranscriber implements Transcriber {
  readonly windows: Span[] = [];
  /** O modelo e as falas do VAD de cada janela transcrita, na ordem. */
  readonly calls: { model: string; speech?: Span[]; threads?: number; vocabulary?: readonly string[] }[] = [];
  /** Os modelos que o `prepare` recebeu, na ordem. */
  readonly prepared: string[] = [];
  /** Os modelos que o benchmark mediu, na ordem. */
  readonly measured: string[] = [];

  private readonly ready = new Set<string>();

  constructor(private readonly options: FakeTranscriberOptions = {}) {}

  async missing(model: string): Promise<number> {
    return this.ready.has(model) ? 0 : (this.options.missingBytes ?? 0);
  }

  async prepare(model: string, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    this.prepared.push(model);
    const steps = this.options.downloadSteps ?? 0;
    for (let i = 1; i <= steps; i++) {
      signal.throwIfAborted();
      if (this.options.stepMs) await new Promise((resolve) => setTimeout(resolve, this.options.stepMs));
      onProgress(i / steps);
    }
    this.ready.add(model);
  }

  async speech(wavPath: string, signal: AbortSignal): Promise<Span[]> {
    signal.throwIfAborted();
    return this.options.speech?.(wavPath) ?? [{ startMs: 0, endMs: 1_000 }];
  }

  async measure(_wavPath: string, _window: Span, model: string, signal: AbortSignal): Promise<number> {
    signal.throwIfAborted();
    this.measured.push(model);
    const rtf = this.options.rtf ?? { small: 0.5, turbo: 1.5, medium: 2 };
    return (rtf[model] ?? 1) * 30_000;
  }

  async transcribe(wavPath: string, window: Span, options: { model: string; speech?: Span[]; threads?: number; vocabulary?: readonly string[] }, signal: AbortSignal): Promise<Word[]> {
    signal.throwIfAborted();
    this.windows.push(window);
    this.calls.push({
      model: options.model,
      ...(options.speech ? { speech: options.speech } : {}),
      ...(options.threads ? { threads: options.threads } : {}),
      ...(options.vocabulary?.length ? { vocabulary: options.vocabulary } : {}),
    });
    const words = this.options.words?.(wavPath, window);
    return words ?? [{ startMs: window.startMs, endMs: window.startMs + 400, text: ` ${basename(wavPath, '.wav')}.` }];
  }
}
