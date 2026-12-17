import { Component, computed, type ElementRef, effect, input, output, viewChild } from '@angular/core';
import { PROVIDERS, type ProviderStatus } from '../../../shared/contracts';
import { icons } from '../core/icons';

/** Aviso de dados da ADR-0017, mostrado antes do primeiro uso de cada provedor. */
@Component({
  selector: 'app-consent-dialog',
  template: `
    <dialog #dialog class="dialogo" data-testid="consent-dialog" (cancel)="$event.preventDefault(); cancelled.emit()">
      <p class="label">Aviso de dados</p>
      <h2 class="titulo">Usar o {{ provider().label }} neste app</h2>
      <ul class="itens">
        <li>
          O texto das reuniões (transcrição, ata, requisitos) vai para o {{ provider().label }}. O áudio não sai do
          seu computador.
        </li>
        <li>
          O {{ provider().label }} pode usar as conversas para treino, conforme a configuração da sua conta. Veja a
          <a [href]="info()?.privacyUrl" target="_blank" rel="noopener">política de privacidade</a> e desligue o uso
          para treino se não quiser isso.
        </li>
        <li>
          O uso da sua assinatura por um app de terceiros é pessoal e segue os
          <a [href]="info()?.termsUrl" target="_blank" rel="noopener">termos do provedor</a>.
        </li>
        @if (provider().mode === 'chave-api') {
          <li class="cobranca" data-testid="consent-billing">
            O login está no modo chave de API: cada execução é cobrada por token na sua conta.
          </li>
        }
        @if (provider().mode === 'configurado-no-opencode') {
          <li>O OpenCode repassa o texto ao provedor configurado nele, com a privacidade e a cobrança desse provedor.</li>
        }
      </ul>
      <div class="acoes">
        <button class="btn" (click)="cancelled.emit()">Agora não</button>
        <button class="btn btn-primary" data-testid="consent-accept" (click)="accepted.emit()">
          <svg viewBox="0 0 24 24"><path [attr.d]="icons.check" /></svg>
          Aceitar e continuar
        </button>
      </div>
    </dialog>
  `,
  styles: `
    .dialogo {
      width: 520px;
      max-width: calc(100vw - 64px);
      padding: var(--space-6);
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--surface);
      color: var(--text);
      box-shadow: 0 24px 64px rgb(0 0 0 / 0.35);
    }
    .dialogo::backdrop {
      background: rgb(0 0 0 / 0.45);
    }
    .titulo {
      margin: var(--space-2) 0 var(--space-4);
      font-size: 17px;
      line-height: 24px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    .itens {
      margin: 0;
      padding-left: var(--space-4);
      display: grid;
      gap: var(--space-2);
      color: var(--text-muted);
    }
    .itens a {
      color: var(--text);
    }
    .cobranca {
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
export class ConsentDialog {
  readonly provider = input.required<ProviderStatus>();
  readonly accepted = output();
  readonly cancelled = output();

  protected readonly icons = icons;
  protected readonly info = computed(() => PROVIDERS.find((p) => p.id === this.provider().id));
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (!dialog.open) dialog.showModal();
    });
  }
}
