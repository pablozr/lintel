import { Component, computed, input } from '@angular/core';
import type { ProjectSummary } from '../../../shared/contracts';
import { currentStage, needsYou } from '../core/format';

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
      stroke-width: 2;
      transform: rotate(-90deg);
    }
    circle {
      stroke: var(--border);
      transition: stroke var(--motion-base) var(--motion-easing);
    }
    .feito {
      stroke: var(--text-subtle);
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

  protected readonly initial = computed(() => this.project().name.trim().charAt(0).toUpperCase() || '·');
  protected readonly arcs = computed(() => {
    const { stages } = this.project();
    const current = currentStage(stages);
    const size = 100 / stages.length;
    return stages.map((stage, i) => ({
      id: stage.id,
      dash: `${size - GAP} ${100 - size + GAP}`,
      offset: -(i * size + GAP / 2),
      state: needsYou(stage.status) ? 'esperando' : stage.status === 'aprovada' ? 'feito' : this.open() && stage === current ? 'atual' : '',
    }));
  });
}
