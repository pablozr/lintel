import { signal } from '@angular/core';
import type { SearchApi, SearchInput, SearchResult } from '../../../shared/contracts';

/** O tempo sem digitar antes de perguntar ao main. */
const DELAY_MS = 150;
const NONE: SearchResult = { hits: [], more: false, speakers: [] };

/** As falas que a paleta mostra: pergunta com atraso, e vale só a resposta do último pedido. */
export class LineSearch {
  readonly result = signal<SearchResult>(NONE);
  readonly pending = signal(false);
  private seq = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly api: SearchApi,
    private readonly fail: (error: unknown) => void,
  ) {}

  ask(input: SearchInput): void {
    const seq = this.cancel();
    this.pending.set(true);
    this.timer = setTimeout(async () => {
      try {
        const result = await this.api.meetings(input);
        if (seq !== this.seq) return;
        this.result.set(result);
      } catch (error) {
        if (seq !== this.seq) return;
        this.fail(error);
      }
      this.pending.set(false);
    }, DELAY_MS);
  }

  stop(): void {
    this.cancel();
    this.pending.set(false);
  }

  /** Falas do pedido anterior saem na hora: um Enter não pode abrir o que já não se pede. */
  private cancel(): number {
    clearTimeout(this.timer);
    this.result.update((r) => (r.hits.length ? { ...r, hits: [], more: false } : r));
    return ++this.seq;
  }
}
