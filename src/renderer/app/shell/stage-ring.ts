import { Component, computed, input } from '@angular/core';
import type { ProjectSummary } from '../../../shared/contracts';
import { currentStage, initial, stageMark } from '../core/format';

/** Vão entre as etapas, em % da volta. */
const GAP = 5;

/** Marca do projeto: a inicial dentro de um anel com um arco por etapa. Igual na sidebar aberta e recolhida. */
@Component({
  selector: 'app-stage-ring',
  host: { 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 28 28">
      @for (arc of arcs(); track arc.id) {
        <circle cx="14" cy="14" r="12.75" pathLength="100" [class]="arc.state" [attr.stroke-dasharray]="arc.dash" [attr.stroke-dashoffset]="arc.offset" />
      }
    </svg>
    <span>{{ initial() }}</span>
  `,
  styles: `
    :host {
      position: relative;
      flex: none;
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      font: 600 12px/1 var(--font-sans);
    }
    svg {
      position: absolute;
      inset: 0;
      fill: none;
      transform: rotate(-90deg);
    }
    circle {
      stroke: var(--text-subtle);
      stroke-width: 1;
      transition: stroke var(--motion-base) var(--motion-easing);
    }
    /* O que já andou é mais grosso: o estado não depende só da cor. */
    .feito,
    .atual,
    .esperando {
      stroke-width: 2.5;
    }
    .feito {
      stroke: var(--text-muted);
    }
    .atual {
      stroke: var(--accent);
    }
    .esperando {
      stroke: var(--warning);
    }
  `,
})
export class StageRing {
  readonly project = input.required<ProjectSummary>();
  /** Só o projeto aberto pinta a etapa atual com o accent. */
  readonly open = input(false);

  protected readonly initial = computed(() => initial(this.project().name).toUpperCase());
  protected readonly arcs = computed(() => {
    const { stages } = this.project();
    const current = currentStage(stages);
    const size = 100 / stages.length;
    return stages.map((stage, i) => {
      const mark = stageMark(stage, stages);
      return {
        id: stage.id,
        dash: `${size - GAP} ${100 - size + GAP}`,
        offset: -(i * size + GAP / 2),
        state: mark === 'revisar' || mark === 'atualizar' ? 'esperando' : mark === 'feito' ? 'feito' : this.open() && stage === current ? 'atual' : '',
      };
    });
  });
}
