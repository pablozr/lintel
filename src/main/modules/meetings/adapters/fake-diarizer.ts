import type { Diarization } from '../domain/speakers';
import type { DiarizeOptions, Diarizer } from '../ports';

export interface FakeDiarizerOptions {
  /** O `Diarizer.model`. Padrão: `falso`. */
  model?: string;
  /** Quantas pessoas se revezam quando a reunião não diz. Padrão: 2. */
  speakers?: number;
  /** O centroide de cada falante. Padrão: um vetor de uma coordenada só por falante, todos distantes. */
  centroid?: (wavPath: string, speaker: number) => number[];
}

/** Diarização de mentira para os testes e o smoke: as falas do VAD se revezam entre as pessoas, em ordem. */
export class FakeDiarizer implements Diarizer {
  /** As trilhas diarizadas, na ordem, e o que cada chamada recebeu. */
  readonly calls: { wavPath: string; options: DiarizeOptions }[] = [];
  readonly model: string;

  constructor(private readonly options: FakeDiarizerOptions = {}) {
    this.model = options.model ?? 'falso';
  }

  async missing(): Promise<number> {
    return 0;
  }

  async prepare(_options: { denoise: boolean }, _onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();
  }

  async diarize(wavPath: string, options: DiarizeOptions, signal: AbortSignal): Promise<Diarization> {
    signal.throwIfAborted();
    this.calls.push({ wavPath, options });
    const people = options.speakers ?? this.options.speakers ?? 2;
    const turns = options.speech.map((span, i) => ({ speaker: i % people, startMs: span.startMs, endMs: span.endMs }));
    const centroids: Record<number, number[]> = {};
    for (const turn of turns)
      centroids[turn.speaker] ??=
        this.options.centroid?.(wavPath, turn.speaker) ?? Array.from({ length: 8 }, (_, i) => (i === turn.speaker % 8 ? 1 : 0));
    return { turns, centroids };
  }
}
