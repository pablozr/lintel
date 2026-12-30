import { Component, computed, DestroyRef, type ElementRef, effect, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import type { CorrectEverywhereInput, TranscriptLine } from '../../../shared/contracts';
import { findTerm, linesToReplace, MAX_LINE_LENGTH, tidyLine } from '../../../shared/replace-words';
import { clock } from './recorder';

/** Como a caixa abre: vazia, ou com a troca que a pessoa acabou de fazer numa fala. */
export interface ReplaceStart {
  term: string;
  replacement: string;
  /** A fala recém-corrigida começa desmarcada. */
  skip: number | null;
}

export type Replacement = Omit<CorrectEverywhereInput, 'projectId' | 'meetingId'>;

/**
 * Trocar uma palavra ou expressão nas falas da reunião, vendo antes cada fala que muda. Só a caixa:
 * quem grava é o painel, ao receber `confirmed`.
 */
@Component({
  selector: 'app-replace-words-dialog',
  template: `
    <dialog #dialog class="dialogo" data-testid="replace-dialog" aria-labelledby="trocar-titulo" (cancel)="$event.preventDefault(); close()" (close)="closed.emit()">
      <h2 class="titulo" id="trocar-titulo">Trocar palavra nesta reunião</h2>
      <div class="campos">
        <label class="campo">
          <span class="caption">Trocar</span>
          <input class="input" data-testid="replace-term" maxlength="200" [disabled]="busy()" [value]="term()" (input)="term.set($any($event.target).value)" />
        </label>
        <label class="campo">
          <span class="caption">Por</span>
          <input class="input" data-testid="replace-with" maxlength="200" [disabled]="busy()" [value]="replacement()" (input)="replacement.set($any($event.target).value)" />
        </label>
      </div>
      <label class="opcao">
        <input type="checkbox" data-testid="replace-case" [disabled]="busy()" [checked]="caseSensitive()" (change)="caseSensitive.set($any($event.target).checked)" />
        Diferenciar maiúsculas de minúsculas
      </label>

      <p class="caption resumo" data-testid="replace-summary" aria-live="polite">{{ summary() }}</p>
      @if (items().length) {
        <ul class="lista">
          @for (item of items(); track item.line) {
            <li>
              <label class="item" data-testid="replace-item">
                <input type="checkbox" [disabled]="busy()" [checked]="!skipped().has(item.line)" (change)="toggle(item.line)" />
                <span class="falas">
                  <span class="caption"><span class="mono">{{ clock(item.start) }}</span> · {{ item.speaker }}</span>
                  <span class="antes">@for (p of item.parts; track $index) {@if (p.hit) {<del>{{ p.text }}</del>} @else {<span>{{ p.text }}</span>}}</span>
                  <span class="depois">@for (p of item.parts; track $index) {@if (p.hit) {<ins>{{ tidyLine(replacement()) }}</ins>} @else {<span>{{ p.text }}</span>}}</span>
                  @if (item.problem && !skipped().has(item.line)) {
                    <span class="erro">{{ item.problem }} Desmarque essa fala ou mude a troca.</span>
                  }
                </span>
              </label>
            </li>
          }
        </ul>
      }

      @if (error(); as message) {
        <p class="erro" role="alert">{{ message }}</p>
      }
      <div class="acoes">
        <button class="btn" data-testid="replace-cancel" [disabled]="busy()" (click)="close()">Cancelar</button>
        <button class="btn btn-primary" data-testid="replace-confirm" [disabled]="busy() || blocked()" (click)="confirm()">
          {{ chosen().length === 1 ? 'Substituir em 1 fala' : 'Substituir em ' + chosen().length + ' falas' }}
        </button>
      </div>
    </dialog>
  `,
  styles: `
    .dialogo {
      width: 560px;
      max-width: calc(100vw - 64px);
      padding: var(--space-6);
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--raised);
      color: var(--text);
      box-shadow: var(--shadow-float);
    }
    .dialogo::backdrop {
      background: var(--scrim);
    }
    .titulo {
      margin: 0 0 var(--space-4);
      font-size: 17px;
      line-height: 24px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    .campos {
      display: flex;
      gap: var(--space-3);
    }
    .campo {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }
    .opcao {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-top: var(--space-3);
    }
    .resumo {
      margin: var(--space-4) 0 var(--space-2);
    }
    .lista {
      max-height: 40vh;
      margin: 0;
      padding: 0;
      overflow-y: auto;
      list-style: none;
    }
    .item {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      padding: var(--space-2) 0;
      border-top: 1px solid var(--hair);
      cursor: pointer;
    }
    .item input {
      margin-top: 2px;
    }
    .falas {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
      overflow-wrap: anywhere;
    }
    .antes {
      color: var(--text-muted);
    }
    ins {
      font-weight: 600;
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
      margin-top: var(--space-6);
    }
  `,
})
export class ReplaceWordsDialog {
  readonly lines = input.required<readonly TranscriptLine[]>();
  readonly labels = input.required<ReadonlyMap<string, string>>();
  readonly start = input.required<ReplaceStart>();
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly confirmed = output<Replacement>();
  readonly closed = output();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly clock = clock;
  protected readonly tidyLine = tidyLine;
  protected readonly term = linkedSignal(() => this.start().term);
  protected readonly replacement = linkedSignal(() => this.start().replacement);
  protected readonly caseSensitive = signal(false);
  /** As falas desmarcadas. Outro termo é outra lista, então a marcação recomeça. */
  protected readonly skipped = linkedSignal<string, ReadonlySet<number>>({
    source: () => `${this.caseSensitive()}\n${this.term()}`,
    computation: (source) => {
      const { term, skip } = this.start();
      return new Set(skip !== null && source === `false\n${term}` ? [skip] : []);
    },
  });

  private readonly texts = computed(() => this.lines().map((l) => l.text));
  protected readonly items = computed(() =>
    linesToReplace(this.texts(), this.term(), this.replacement(), this.caseSensitive()).map(({ line, before, after, count }) => {
      const parts: { text: string; hit: boolean }[] = [];
      let at = 0;
      for (const { start, end } of findTerm(before, this.term(), this.caseSensitive())) {
        parts.push({ text: before.slice(at, start), hit: false }, { text: before.slice(start, end), hit: true });
        at = end;
      }
      parts.push({ text: before.slice(at), hit: false });
      const { start, speaker } = this.lines()[line]!;
      const problem = !after ? 'A fala ficaria vazia.' : after.length > MAX_LINE_LENGTH ? `A fala passaria de ${MAX_LINE_LENGTH} caracteres.` : null;
      return { line, before, count, parts, problem, start, speaker: this.labels().get(speaker) ?? speaker };
    }),
  );
  protected readonly chosen = computed(() => this.items().filter((i) => !this.skipped().has(i.line)));
  protected readonly blocked = computed(() => !this.chosen().length || this.chosen().some((i) => i.problem));
  protected readonly summary = computed(() => {
    if (!this.term().trim()) return 'Escreva a palavra ou expressão errada. Só a palavra inteira conta.';
    const items = this.items();
    if (!items.length) return 'Nada muda: nenhuma fala tem essa palavra, ou ela já está assim.';
    const count = items.reduce((sum, i) => sum + i.count, 0);
    const found = `${count} ${count === 1 ? 'ocorrência' : 'ocorrências'} em ${items.length} ${items.length === 1 ? 'fala' : 'falas'}.`;
    return this.replacement().trim() ? found : `${found} Com "Por" vazio, o trecho é apagado.`;
  });

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (!dialog.open) dialog.showModal();
    });
    // Fechar antes de sair da tela devolve o foco a quem abriu.
    inject(DestroyRef).onDestroy(() => this.dialog().nativeElement.close());
  }

  protected toggle(line: number): void {
    this.skipped.update((set) => {
      const next = new Set(set);
      if (!next.delete(line)) next.add(line);
      return next;
    });
  }

  protected close(): void {
    if (!this.busy()) this.closed.emit();
  }

  protected confirm(): void {
    if (this.busy() || this.blocked()) return;
    this.confirmed.emit({
      term: this.term(),
      replacement: this.replacement(),
      caseSensitive: this.caseSensitive(),
      lines: this.chosen().map((i) => ({ line: i.line, current: i.before })),
    });
  }
}
