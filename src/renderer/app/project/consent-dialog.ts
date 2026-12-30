import { Component, computed, type ElementRef, effect, input, output, viewChild } from '@angular/core';
import { PROVIDERS, type ProviderStatus } from '../../../shared/contracts';

/** Aviso de dados da ADR-0017, mostrado antes do primeiro uso de cada provedor. */
@Component({
  selector: 'app-consent-dialog',
  template: `
    <dialog #dialog class="dialogo" data-testid="consent-dialog" aria-labelledby="aviso-titulo" (cancel)="$event.preventDefault(); cancelled.emit()">
      <h2 class="titulo" id="aviso-titulo">Usar o {{ provider().label }} neste app</h2>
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
          Aceitar e continuar
        </button>
      </div>
    </dialog>
  `,
  styles: `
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
  `,
})
export class ConsentDialog {
  readonly provider = input.required<ProviderStatus>();
  readonly accepted = output();
  readonly cancelled = output();

  protected readonly info = computed(() => PROVIDERS.find((p) => p.id === this.provider().id));
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (!dialog.open) dialog.showModal();
    });
  }
}
