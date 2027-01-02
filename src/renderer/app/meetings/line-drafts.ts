import { inject, Injectable, signal } from '@angular/core';
import type { LineDraft } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';

/** O que uma queda pode levar do que se digita. */
const EVERY_MS = 1000;
/** Um minuto: o arquivo que ficasse para trás voltaria na próxima abertura. */
const DROP_ATTEMPTS = 60;

/**
 * A correção de fala em andamento, guardada fora da tela para voltar depois de uma queda ou do desligamento.
 * Falhar aqui não avisa nem atrapalha: a edição e o salvamento seguem como se isto não existisse.
 */
@Injectable({ providedIn: 'root' })
export class LineDrafts {
  private readonly api = inject(LINTEL_API);
  /** Os que sobraram da última vez e a pessoa ainda não decidiu. */
  readonly recovered = signal<LineDraft[]>([]);
  /** Os que esta tela já abriu ou apagou: a lista do disco não os traz de volta. */
  private readonly handled = new Set<string>();
  private current: string | null = null;
  private waiting: LineDraft | null = null;
  private writing = false;

  async load(): Promise<void> {
    try {
      const found = await this.api.drafts.list();
      this.recovered.set(found.filter((d) => !this.handled.has(d.id)));
    } catch {
      // Os arquivos seguem lá: a próxima abertura tenta de novo.
    }
  }

  keep(draft: LineDraft): void {
    this.take(draft.id);
    this.current = draft.id;
    this.waiting = draft;
    if (!this.writing) void this.write();
  }

  async drop(id: string): Promise<void> {
    this.take(id);
    if (this.current === id) this.current = this.waiting = null;
    for (let attempt = 1; attempt <= DROP_ATTEMPTS && this.current !== id; attempt++) {
      try {
        return await this.api.drafts.drop(id);
      } catch {
        await pause();
      }
    }
  }

  private take(id: string): void {
    this.handled.add(id);
    if (this.recovered().some((d) => d.id === id)) this.recovered.update((all) => all.filter((d) => d.id !== id));
  }

  /** A primeira mudança vai na hora; as seguintes, juntas, uma vez por intervalo. */
  private async write(): Promise<void> {
    this.writing = true;
    while (this.waiting) {
      const draft = this.waiting;
      this.waiting = null;
      try {
        await this.api.drafts.keep(draft);
      } catch {
        // Tenta de novo, a menos que haja texto mais novo ou que ele já tenha sido apagado.
        if (this.current === draft.id) this.waiting ??= draft;
      }
      await pause();
    }
    this.writing = false;
  }
}

const pause = () => new Promise((done) => setTimeout(done, EVERY_MS));
