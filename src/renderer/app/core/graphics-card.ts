import { computed, inject, Injectable, signal } from '@angular/core';
import type { GraphicsCardStatus } from '../../../shared/contracts';
import { LINTEL_API } from './api';
import { downloadSize } from './first-steps';
import { errorMessage } from './format';
import { Workspace } from './workspace';

const DISMISSED_KEY = 'lintel.placa-de-video';
const POLL_MS = 500;

/** A placa de vídeo na transcrição (ADR-0039): a oferta na tela inicial e o interruptor das configurações. */
@Injectable({ providedIn: 'root' })
export class GraphicsCard {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  private polling = false;

  readonly status = signal<GraphicsCardStatus | null>(null);
  /** A resposta vale para esta máquina, por isso fica no localStorage. */
  private readonly dismissed = signal(localStorage.getItem(DISMISSED_KEY) !== null);
  /** Quem clicou acompanha o download e a falha ali mesmo. */
  private readonly startedHere = signal(false);

  readonly enabled = computed(() => ['baixando', 'ligada', 'falhou'].includes(this.status()?.state ?? ''));
  readonly percent = computed(() => Math.round((this.status()?.progress ?? 0) * 100));
  readonly size = computed(() => downloadSize(this.status()?.downloadBytes ?? 0));
  readonly offerVisible = computed(() => {
    const state = this.status()?.state;
    if (state === 'oferta') return !this.dismissed();
    return this.startedHere() && (state === 'baixando' || state === 'falhou');
  });

  async load(): Promise<void> {
    await this.ws.run(async () => this.status.set(await this.api.meetings.graphicsCard()));
    void this.poll();
  }

  async enable(): Promise<void> {
    this.dismiss();
    this.startedHere.set(true);
    await this.ws.run(async () => this.status.set(await this.api.meetings.enableGraphicsCard()));
    void this.poll();
  }

  async disable(): Promise<void> {
    // Quem desligou já respondeu: a tela inicial não oferece de novo.
    this.dismiss();
    this.startedHere.set(false);
    await this.ws.run(async () => {
      await this.api.settings.setGpu(false);
      this.status.set(await this.api.meetings.graphicsCard());
    });
  }

  dismiss(): void {
    localStorage.setItem(DISMISSED_KEY, 'sim');
    this.dismissed.set(true);
  }

  private async poll(): Promise<void> {
    if (this.polling) return;
    this.polling = true;
    while (this.status()?.state === 'baixando') {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      // Fora do `ws.run`, que apagaria a cada volta o erro de outra tela.
      try {
        this.status.set(await this.api.meetings.graphicsCard());
      } catch (error) {
        this.status.update((s) => s && { ...s, state: 'falhou', error: errorMessage(error) });
      }
    }
    this.polling = false;
  }
}
