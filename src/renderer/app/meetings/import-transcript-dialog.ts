import { Component, type ElementRef, effect, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import type { ChosenTranscript, ImportedTranscript } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage } from '../core/format';

/** `2026-12-20T14:30`, a hora local no formato do `datetime-local`. */
export function localDateTime(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** A confirmação da data da reunião importada: o VTT não diz quando ela foi. */
@Component({
  selector: 'app-import-transcript-dialog',
  template: `
    <dialog #dialog class="dialogo" data-testid="import-dialog" aria-labelledby="importar-titulo" (cancel)="$event.preventDefault(); close()">
      <h2 class="titulo" id="importar-titulo">Importar transcrição</h2>
      <p>{{ chosen().fileName }}</p>
      <label class="campo">
        <span>Quando foi a reunião</span>
        <input class="input" type="datetime-local" data-testid="import-date" [value]="when()" (input)="when.set($any($event.target).value)" />
      </label>
      <p>O arquivo não traz a data. A sugerida é a da última alteração dele.</p>
      @if (error(); as message) {
        <p class="erro" role="alert">{{ message }}</p>
      }
      <div class="acoes">
        <button class="btn" [disabled]="busy()" (click)="close()">Cancelar</button>
        <button class="btn btn-primary" data-testid="import-confirm" [disabled]="busy() || !when()" (click)="confirm()">Importar</button>
      </div>
    </dialog>
  `,
  styles: `
    .dialogo {
      width: 440px;
      max-width: calc(100vw - 64px);
      padding: var(--space-6);
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--raised);
      color: var(--text);
      box-shadow: var(--shadow-float);
    }
    .dialogo:focus-visible {
      outline: 0;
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
    .campo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      margin: var(--space-3) 0;
    }
    .campo .input {
      width: auto;
    }
    p:not(.erro) {
      margin: 0;
      color: var(--text-muted);
      overflow-wrap: anywhere;
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
      margin-top: var(--space-6);
    }
  `,
})
export class ImportTranscriptDialog {
  readonly projectId = input.required<string>();
  readonly chosen = input.required<ChosenTranscript>();
  readonly imported = output<ImportedTranscript>();
  readonly closed = output();

  private readonly api = inject(LINTEL_API);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly when = linkedSignal(() => localDateTime(this.chosen().modifiedAt));
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (!dialog.open) dialog.showModal();
    });
  }

  protected close(): void {
    if (!this.busy()) this.closed.emit();
  }

  protected async confirm(): Promise<void> {
    this.error.set(null);
    this.busy.set(true);
    try {
      // Sem fuso, o `Date` lê como hora local.
      this.imported.emit(await this.api.meetings.importTranscript(this.projectId(), new Date(this.when()).toISOString()));
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
