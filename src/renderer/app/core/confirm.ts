import { Injectable, signal } from '@angular/core';

export interface Question {
  title: string;
  text: string;
  /** O verbo do botão que confirma. */
  action: string;
  /** Apaga ou desfaz algo. */
  danger?: boolean;
}

/** Pergunta antes de uma ação sem volta. Uma por vez: outra pergunta responde "não" à anterior. */
@Injectable({ providedIn: 'root' })
export class Confirm {
  readonly question = signal<Question | null>(null);
  private resolve: ((yes: boolean) => void) | null = null;

  ask(question: Question): Promise<boolean> {
    this.answer(false);
    this.question.set(question);
    return new Promise((resolve) => (this.resolve = resolve));
  }

  answer(yes: boolean): void {
    this.question.set(null);
    this.resolve?.(yes);
    this.resolve = null;
  }
}
