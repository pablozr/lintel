import { Component, inject } from '@angular/core';
import { GraphicsCard } from '../core/graphics-card';

/** A oferta de usar a placa de vídeo, na tela inicial. Só aparece se a placa passou no teste. */
@Component({
  selector: 'app-graphics-card-offer',
  template: `
    @if (card.offerVisible()) {
      <section aria-label="Placa de vídeo" data-testid="gpu-offer" [attr.data-state]="card.status()?.state">
        <div class="texto">
          <b>Transcrever mais rápido com a placa de vídeo</b>
          @switch (card.status()?.state) {
            @case ('baixando') {
              <span aria-live="off">Baixando: {{ card.percent() }}%. Pode usar o app enquanto isso.</span>
              <span class="barra-progresso" role="progressbar" aria-label="Download do modelo da placa" [attr.aria-valuenow]="card.percent()">
                <i [style.width.%]="card.percent()"></i>
              </span>
            }
            @case ('falhou') {
              <span class="falha" role="alert">{{ card.status()?.error }} O processador continua transcrevendo.</span>
            }
            @default {
              <span>A {{ card.status()?.name }} passou no teste. Falta baixar {{ card.size() }}, uma vez só.</span>
            }
          }
        </div>
        @if (card.status()?.state === 'oferta') {
          <button class="btn btn-ghost" data-testid="gpu-offer-dismiss" (click)="card.dismiss()">Agora não</button>
        }
        @if (card.status()?.state !== 'baixando') {
          <button class="btn" data-testid="gpu-offer-accept" (click)="card.enable()">
            {{ card.status()?.state === 'falhou' ? 'Tentar de novo' : 'Baixar e usar' }}
          </button>
        }
      </section>
    }
  `,
  styles: `
    section {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-bottom: 28px;
      padding: 14px 12px;
      border-top: 1px solid var(--hair);
      border-bottom: 1px solid var(--hair);
      font: var(--font-ui);
      color: var(--text-muted);
    }
    .texto {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      min-width: 0;
    }
    b {
      font: 500 14px/20px var(--font-sans);
      color: var(--text);
    }
    .falha {
      color: var(--danger);
    }
    .barra-progresso {
      width: min(320px, 100%);
      height: 4px;
      margin-top: 6px;
      overflow: hidden;
      border-radius: 2px;
      background: var(--selected);
    }
    .barra-progresso i {
      display: block;
      height: 100%;
      background: var(--accent);
    }
  `,
})
export class GraphicsCardOffer {
  protected readonly card = inject(GraphicsCard);

  constructor() {
    // Só com a tela inicial aberta: o teste da placa leva alguns segundos e não atrasa quem foi direto a um projeto.
    void this.card.load();
  }
}
