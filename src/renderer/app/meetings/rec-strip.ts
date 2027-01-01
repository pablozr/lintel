import { Component, computed, inject, output } from '@angular/core';
import { clock, Recorder } from './recorder';

/**
 * Faixa da gravação em cima do composer: ponto vivo, timer e a onda do áudio de verdade (microfone
 * e sistema, o mais alto dos dois) correndo da direita para a esquerda. As barras mais velhas
 * apagam. Só aparece gravando; clicar volta para a Reunião.
 */
@Component({
  selector: 'app-rec-strip',
  host: { 'data-testid': 'rec-composer' },
  template: `
    <button class="faixa" title="Voltar para a gravação" (click)="opened.emit()">
      <span class="vivo" aria-hidden="true"></span>
      <span class="mono tempo">{{ time() }}</span>
      <span class="onda" aria-hidden="true">
        @for (bar of rec.trace(); track $index) {
          <i [style.transform]="'scaleY(' + (0.08 + bar * 0.0092) + ')'" [style.opacity]="0.25 + ($index / rec.trace().length) * 0.75"></i>
        }
      </span>
      <span class="caption rotulo">{{ rec.state() === 'parando' ? 'Salvando…' : 'Gravando' }}</span>
    </button>
  `,
  styles: `
    :host {
      display: block;
      margin: calc(var(--space-1) * -1) 0 var(--space-2);
      padding-bottom: var(--space-2);
      border-bottom: 1px solid var(--hair);
      animation: surgir var(--motion-base) var(--motion-easing);
    }
    .faixa {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      width: 100%;
      height: 28px;
      padding: 0 var(--space-1);
      border: 0;
      border-radius: var(--radius-md);
      background: none;
      color: var(--text);
      font: var(--font-ui);
      cursor: pointer;
    }
    .faixa:hover {
      background: var(--hover);
    }
    .vivo {
      flex: none;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--danger);
      animation: vivo 1.6s ease-in-out infinite;
    }
    @keyframes vivo {
      50% {
        opacity: 0.35;
      }
    }
    .tempo {
      flex: none;
      color: var(--text);
      font-variant-numeric: tabular-nums;
    }
    .onda {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2px;
      height: 20px;
      overflow: hidden;
    }
    /* Só transform: animar a altura refaria o layout a cada quadro. */
    .onda i {
      height: 100%;
      flex: 1;
      max-width: 3px;
      min-width: 2px;
      border-radius: 1px;
      background: var(--accent);
      transition: transform 90ms linear;
    }
    .rotulo {
      flex: none;
      color: var(--text-muted);
    }
  `,
})
export class RecStrip {
  protected readonly rec = inject(Recorder);
  readonly opened = output();
  protected readonly time = computed(() => clock(this.rec.elapsed()));
}
