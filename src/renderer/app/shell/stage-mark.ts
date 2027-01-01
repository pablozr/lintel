import { Component, input } from '@angular/core';
import type { StageMark } from '../core/format';

/** O estado de uma etapa num sinal de 16px. Cada estado tem a sua forma, além da cor; o texto fica com quem usa. */
@Component({
  selector: 'app-stage-mark',
  host: { 'aria-hidden': 'true', '[class]': 'mark()' },
  template: `
    <svg viewBox="0 0 16 16">
      @switch (mark()) {
        @case ('feito') {
          <circle class="cheio" cx="8" cy="8" r="7" />
          <path class="visto" d="m5 8.2 2.1 2.1L11 6.2" />
        }
        @case ('revisar') {
          <circle cx="8" cy="8" r="6.25" />
          <circle class="cheio" cx="8" cy="8" r="3" />
        }
        @case ('atualizar') {
          <circle cx="8" cy="8" r="6.25" />
          <path d="M8 4.9v3.6M8 11v.1" />
        }
        @case ('rodando') {
          <circle cx="8" cy="8" r="6.25" pathLength="100" stroke-dasharray="70 30" />
        }
        @case ('neutro') {
          <circle class="cheio" cx="8" cy="8" r="2.5" />
        }
        @default {
          <circle cx="8" cy="8" r="6.25" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      flex: none;
      display: block;
      width: 16px;
      height: 16px;
      color: var(--border-strong);
    }
    :host(.feito),
    :host(.neutro) {
      color: var(--text-subtle);
    }
    :host(.revisar),
    :host(.atualizar) {
      color: var(--warning);
    }
    :host(.rodando) {
      color: var(--accent);
    }
    svg {
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .cheio {
      fill: currentColor;
      stroke: none;
    }
    .visto {
      stroke: var(--surface);
    }
  `,
})
export class StageMarkIcon {
  readonly mark = input.required<StageMark>();
}
