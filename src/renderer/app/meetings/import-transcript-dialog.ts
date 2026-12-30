import { Component, DestroyRef, type ElementRef, effect, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import type { ChosenTranscript, ImportedTranscript } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage } from '../core/format';

/** `2026-12-20T14:30`, a hora local no formato do `datetime-local`. */
export function localDateTime(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** A confirmação da data da reunião importada (o arquivo não diz quando ela foi) e, na gravação, o andamento. */
@Component({
  selector: 'app-import-transcript-dialog',
  template: `
    <dialog #dialog class="dialogo" data-testid="import-dialog" aria-labelledby="importar-titulo" (cancel)="$event.preventDefault(); close()" (close)="reopen()">
      <h2 class="titulo" id="importar-titulo">{{ kind() === 'vtt' ? 'Importar transcrição' : 'Importar gravação' }}</h2>
      <p>{{ chosen().fileName }}</p>
      @if (chosen().warning; as warning) {
        <p class="aviso" role="status" data-testid="import-warning">{{ warning }}</p>
      }
      <label class="campo">
        <span>Quando foi a reunião</span>
        <input class="input" type="datetime-local" data-testid="import-date" [disabled]="busy()" [value]="when()" (input)="when.set($any($event.target).value)" />
      </label>
      <p>O arquivo não traz a data. A sugerida é a da última alteração dele.</p>
      @if (kind() === 'audio' && busy()) {
        <label class="andamento">
          <span>{{ canceling() ? 'Cancelando…' : 'Convertendo o áudio… ' + percent() + '%' }}</span>
          <progress data-testid="import-progress" max="100" [value]="percent()"></progress>
        </label>
      }
      @if (error(); as message) {
        <p class="erro" role="alert">{{ message }}</p>
      }
      <div class="acoes">
        <button class="btn" data-testid="import-cancel" [disabled]="busy() && (kind() === 'vtt' || canceling())" (click)="close()">Cancelar</button>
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
    .aviso {
      margin: var(--space-3) 0 0;
      color: var(--warning);
    }
    p:not(.erro, .aviso) {
      margin: 0;
      color: var(--text-muted);
      overflow-wrap: anywhere;
    }
    .andamento {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      margin-top: var(--space-4);
      font-variant-numeric: tabular-nums;
    }
    .andamento progress {
      width: 100%;
      accent-color: var(--accent);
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
  readonly kind = input.required<'vtt' | 'audio'>();
  readonly chosen = input.required<ChosenTranscript>();
  readonly imported = output<ImportedTranscript>();
  readonly closed = output();

  private readonly api = inject(LINTEL_API);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly when = linkedSignal(() => localDateTime(this.chosen().modifiedAt));
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly percent = signal(0);
  protected readonly canceling = signal(false);
  private destroyed = false;

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (!dialog.open) dialog.showModal();
    });
    // A tela saiu no meio (outro projeto, outra etapa): a conversão não continua escondida.
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      if (this.busy() && this.kind() === 'audio') void this.api.meetings.cancelImport();
    });
  }

  protected close(): void {
    if (!this.busy()) this.closed.emit();
    else if (this.kind() === 'audio') {
      this.canceling.set(true);
      void this.api.meetings.cancelImport();
    }
  }

  /** O Chromium fecha o diálogo no segundo Esc mesmo sem permissão: com a importação andando, ele volta. */
  protected reopen(): void {
    if (this.busy()) this.dialog().nativeElement.showModal();
  }

  protected async confirm(): Promise<void> {
    this.error.set(null);
    this.busy.set(true);
    this.canceling.set(false);
    this.percent.set(0);
    const stop = this.kind() === 'audio' ? this.api.meetings.onImportProgress((f) => this.percent.set(Math.floor(f * 100))) : undefined;
    try {
      const { meetings } = this.api;
      // Sem fuso, o `Date` lê como hora local.
      const startedAt = new Date(this.when()).toISOString();
      const result = this.kind() === 'vtt'
        ? await meetings.importTranscript(this.projectId(), startedAt)
        : await meetings.importRecording(this.projectId(), startedAt);
      if (this.destroyed) return;
      if (result) this.imported.emit(result);
      else this.closed.emit();
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
      stop?.();
    }
  }
}
