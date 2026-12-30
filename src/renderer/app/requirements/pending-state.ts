import { afterNextRender, type Injector, signal } from '@angular/core';
import { errorMessage } from '../core/format';

export interface Failure {
  readonly text: string;
  readonly retry: () => unknown;
}

/** Gravações em andamento por projeto. Fora da classe: sair da etapa desmonta a seção, e a gravação continua. */
const writing = new Map<string, Promise<unknown>>();

/** O que as seções de Pendências têm em comum: uma gravação por vez, erro no lugar e leitura sem atraso. */
export class PendingState {
  readonly busy = signal(false);
  readonly failed = signal<Failure | null>(null);
  private turn = 0;
  private project = '';

  /** Troca de projeto: o que estava a caminho não vale mais. */
  reset(project: string): void {
    this.turn++;
    this.project = project;
    this.failed.set(null);
  }

  /** Só a última leitura vale, e nenhuma que tenha saído antes de uma gravação do projeto terminar. */
  async load<T>(read: () => Promise<T>, apply: (value: T) => void): Promise<void> {
    const project = this.project;
    while (writing.has(project)) await writing.get(project);
    if (project !== this.project) return;
    const turn = ++this.turn;
    const value = await read();
    if (turn === this.turn) apply(value);
  }

  /**
   * Grava. Devolve se deu certo; se não deu, o item fica na tela com o erro e o "Tentar de novo".
   * Exportar não muda a lista: uma leitura a caminho continua valendo.
   */
  async save<T>(what: string, write: () => Promise<T>, apply: (value: T) => void, retry: () => unknown, changesList = true): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    this.failed.set(null);
    const project = this.project;
    try {
      const current = write();
      if (changesList) hold(project, current);
      const value = await current;
      if (project !== this.project) return false;
      if (changesList) this.turn++;
      apply(value);
      return true;
    } catch (error) {
      if (project === this.project) this.failed.set({ text: `Não deu para ${what}. ${errorMessage(error)}`, retry });
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}

function hold(project: string, write: Promise<unknown>): void {
  const all = Promise.allSettled([writing.get(project), write]).then(() => {
    if (writing.get(project) === all) writing.delete(project);
  });
  writing.set(project, all);
}

/**
 * O botão acionado some da lista ou fica desligado, e o foco cairia no `body`. Chame antes de gravar;
 * a função devolvida leva o foco, depois de desenhar, ao item seguinte, à primeira reserva que existir ou à aba.
 */
export function holdFocus(host: HTMLElement, injector: Injector, selector: string, ...fallbacks: string[]): () => void {
  const active = document.activeElement as HTMLElement | null;
  if (!active || !host.contains(active)) return () => {};
  const index = Math.max(0, [...host.querySelectorAll<HTMLElement>(selector)].indexOf(active));
  return () =>
    afterNextRender(
      () => {
        if (document.activeElement && document.activeElement !== document.body) return;
        const items = host.querySelectorAll<HTMLElement>(selector);
        const reserve = () => fallbacks.map((fallback) => host.querySelector<HTMLElement>(fallback)).find((found) => found);
        (items[Math.min(index, items.length - 1)] ?? reserve() ?? document.getElementById('aba-pendencias'))?.focus();
      },
      { injector },
    );
}
