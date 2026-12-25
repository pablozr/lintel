import { Component, type ElementRef, effect, inject, input, output, signal, viewChild } from '@angular/core';
import type { ProjectSummary } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage } from '../core/format';

/** Liga a troca de dados pessoais por marcadores antes de o texto ir ao agente (ADR-0033). */
@Component({
  selector: 'app-redaction-dialog',
  template: `
    <dialog #dialog class="dialogo" data-testid="redaction-dialog" aria-labelledby="ocultar-titulo" (cancel)="$event.preventDefault(); close()">
      <h2 class="titulo" id="ocultar-titulo">Ocultar dados pessoais</h2>
      <p>O agente recebe marcadores, como CPF_OCULTO_1 e PESSOA_OCULTA_1, no lugar dos dados. Aqui no app você continua vendo os dados de verdade.</p>
      <div class="linha">
        <span id="ocultar-rotulo">Ocultar CPF, telefone, e-mail e nomes</span>
        <button
          class="interruptor"
          role="switch"
          data-testid="redaction-toggle"
          aria-labelledby="ocultar-rotulo"
          [attr.aria-checked]="on()"
          [disabled]="busy()"
          (click)="on.set(!on())"
        >
          <span></span>
        </button>
      </div>
      @if (on()) {
        <label class="campo">
          <span>Nomes, um por linha</span>
          <textarea
            class="input nomes"
            data-testid="redaction-names"
            rows="5"
            placeholder="Mariana Souza"
            spellcheck="false"
            [disabled]="busy()"
            [value]="names()"
            (input)="names.set($any($event.target).value)"
          ></textarea>
          <span class="caption">Escreva também os apelidos. Só some do texto o nome que estiver aqui.</span>
        </label>
        <p class="atencao">
          Escapam um número dito por extenso e um nome que a transcrição errou. Imagens e PDFs não vão ao agente.
        </p>
      }
      @if (error(); as message) {
        <p class="erro" role="alert">{{ message }}</p>
      }
      <div class="acoes">
        <button class="btn" (click)="close()">Cancelar</button>
        <button class="btn btn-primary" data-testid="redaction-save" [disabled]="busy()" (click)="save()">Salvar</button>
      </div>
    </dialog>
  `,
  styles: `
    .dialogo {
      width: 480px;
      max-width: calc(100vw - 64px);
      padding: var(--space-6);
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--raised);
      color: var(--text);
      box-shadow: var(--shadow-float);
    }
    /* O foco cai no diálogo ao abrir e quando o botão some; o contorno é para os controles. */
    .dialogo:focus-visible {
      outline: 0;
    }
    .dialogo::backdrop {
      background: var(--scrim);
    }
    .titulo {
      margin: 0 0 var(--space-3);
      font-size: 17px;
      line-height: 24px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    p:not(.erro) {
      margin: 0 0 var(--space-2);
      color: var(--text-muted);
    }
    .linha {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      margin: var(--space-4) 0;
    }
    .campo {
      display: grid;
      gap: var(--space-2);
      margin-bottom: var(--space-3);
    }
    .nomes {
      height: auto;
      padding: var(--space-2) var(--space-3);
      line-height: 20px;
      resize: vertical;
    }
    .atencao {
      color: var(--warning);
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
      margin-top: var(--space-6);
    }
  `,
})
export class RedactionDialog {
  readonly project = input.required<ProjectSummary>();
  readonly closed = output();

  private readonly api = inject(LINTEL_API);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  /** Ocupado também até ler a lista: salvar antes disso apagaria os nomes. */
  protected readonly busy = signal(true);
  protected readonly on = signal(false);
  protected readonly names = signal('');
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (dialog.open) return;
      dialog.showModal();
      void this.load();
    });
  }

  protected close(): void {
    this.closed.emit();
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    this.busy.set(true);
    try {
      await this.api.projects.setRedaction(this.project().id, this.on() ? this.names().split('\n') : null);
      this.closed.emit();
    } catch (error) {
      this.error.set(errorMessage(error));
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      const names = await this.api.projects.redaction(this.project().id);
      this.on.set(names !== null);
      this.names.set((names ?? []).join('\n'));
      this.busy.set(false);
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }
}
