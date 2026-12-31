import type { Track } from '../../../../shared/contracts';
import type { LiveListener, LiveSession, LiveTranscriber } from '../ports';

export interface FakeLiveTranscriberOptions {
  /** Quantos bytes o `missing` diz que faltam, até o `prepare`. Padrão: nenhum. */
  missingBytes?: number;
}

/** Motor ao vivo de mentira: cada pedaço vira uma palavra firme, com o nome da trilha, e um palpite. */
export class FakeLiveTranscriber implements LiveTranscriber {
  /** As trilhas de cada sessão aberta, na ordem. */
  readonly opened: (readonly Track[])[] = [];
  /** Amostras recebidas de cada trilha na última sessão. */
  readonly samples: Partial<Record<Track, number>> = {};
  /** Quem ouve a última sessão: o teste fala por ela. */
  listener: LiveListener | null = null;
  behind = 0;
  closed = false;
  prepared = 0;

  constructor(private readonly options: FakeLiveTranscriberOptions = {}) {}

  async missing(): Promise<number> {
    return this.prepared ? 0 : (this.options.missingBytes ?? 0);
  }

  async prepare(onProgress: (fraction: number) => void): Promise<void> {
    if ((await this.missing()) > 0) onProgress(1);
    this.prepared++;
  }

  open(tracks: readonly Track[], listener: LiveListener): LiveSession {
    this.opened.push(tracks);
    this.listener = listener;
    this.closed = false;
    for (const track of ['mic', 'sistema'] as const) delete this.samples[track];
    return {
      push: (track, pcm) => {
        const start = (this.samples[track] ?? 0) / 16_000;
        this.samples[track] = (this.samples[track] ?? 0) + pcm.length;
        listener.heard(track, [
          { type: 'firmes', words: [{ text: `${track}.`, start, end: start + 0.4 }] },
          { type: 'provisorias', words: [{ text: 'talvez', start: start + 0.5, end: start + 0.8 }] },
        ]);
      },
      behindMs: () => this.behind,
      close: () => void (this.closed = true),
    };
  }
}
