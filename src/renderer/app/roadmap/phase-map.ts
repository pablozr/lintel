import { Component, computed, input, output, signal } from '@angular/core';
import type { RoadmapPhase } from '../../../shared/contracts';
import { laneGap, phaseLanes } from './phase-lanes';

const ROW = 36;
const RADIUS = 10;

/** "da 1, da 2 e da 3": os números das fases numa frase, sem repetir. */
export function phaseList(numbers: readonly number[], article: 'a' | 'da'): string {
  const names = [...new Set(numbers)].map((n) => `${article} ${n}`);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names.at(-1)}` : (names[0] ?? '');
}

export function taskCount(phase: RoadmapPhase): string {
  const tasks = phase.waves.flat().length;
  return tasks === 1 ? '1 tarefa' : `${tasks} tarefas`;
}

/** O roadmap inteiro de uma vez: a ordem das fases, o que espera o quê e o tamanho de cada uma. */
@Component({
  selector: 'app-phase-map',
  template: `
    <p class="total" data-testid="phase-map-total">{{ total() }}</p>
    <nav aria-label="Mapa das fases">
      <svg aria-hidden="true" [attr.width]="width()" [attr.height]="phases().length * row">
        @for (l of links(); track $index) {
          <path [attr.d]="l.path" [class.ligada]="near() === l.from || near() === l.to" />
        }
      </svg>
      <ol (pointerleave)="near.set(null)">
        @for (p of phases(); track p.number; let i = $index) {
          <li>
            <button
              data-testid="phase-link"
              [style.padding-left.px]="width() + 12"
              (pointerenter)="near.set(i)"
              (focus)="near.set(i)"
              (blur)="near.set(null)"
              (click)="go.emit(p.number)"
            >
              <span class="ponto" [class.livre]="!p.dependsOn.length" [style.left.px]="lanes().lanes[i]! * gap()"><span class="leitor">Fase </span>{{ p.number }}<span class="leitor">: </span></span>
              <span class="nome" [title]="p.name">{{ p.name }}</span>
              <span class="depois"><span class="leitor">, </span>{{ p.dependsOn.length ? 'depois ' + list(p.dependsOn, 'da') : 'pode começar já' }}</span>
              <span class="tarefas"><span class="leitor">, </span>{{ tasks(p) }}</span>
            </button>
          </li>
        }
      </ol>
    </nav>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 40px;
      padding-bottom: var(--space-6);
      border-bottom: 1px solid var(--hair);
      container-type: inline-size;
    }
    .total {
      margin: 0 0 var(--space-2);
      font: var(--font-ui);
      color: var(--text-muted);
    }
    nav {
      position: relative;
      isolation: isolate;
    }
    svg {
      position: absolute;
      top: 0;
      left: 0;
      z-index: 1;
      pointer-events: none;
    }
    path {
      fill: none;
      stroke: var(--border-strong);
      stroke-width: 1.5;
      transition: stroke var(--motion-fast) var(--motion-easing);
    }
    path.ligada {
      stroke: var(--text);
    }
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    button {
      position: relative;
      display: flex;
      align-items: center;
      gap: var(--space-4);
      width: 100%;
      height: 36px;
      padding: 0 var(--space-2) 0 0;
      border: 0;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--text);
      font: 500 14px/20px var(--font-sans);
      text-align: left;
      cursor: pointer;
    }
    button:hover {
      background: var(--hover);
    }
    .ponto {
      position: absolute;
      top: 8px;
      /* Opaco e por cima das ligações: apertadas, as faixas passam por trás do número. */
      z-index: 2;
      display: grid;
      grid-auto-flow: column;
      place-content: center;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: linear-gradient(var(--selected), var(--selected)), var(--surface);
      font: 600 11px/20px var(--font-sans);
      font-variant-numeric: tabular-nums;
    }
    .ponto.livre {
      background: var(--accent-subtle);
      color: var(--accent-ink);
    }
    .nome,
    .depois {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .nome {
      flex: 1;
      min-width: 96px;
    }
    .depois,
    .tarefas {
      font: var(--font-caption);
      color: var(--text-muted);
    }
    .depois {
      max-width: 45%;
    }
    .tarefas {
      flex: none;
      min-width: 64px;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    /* Estreito, o nome vem primeiro: o número de tarefas está no título da fase. */
    @container (max-width: 440px) {
      .tarefas {
        display: none;
      }
    }
  `,
})
export class PhaseMap {
  readonly phases = input.required<readonly RoadmapPhase[]>();
  /** Pediram para ir a uma fase, pelo número. */
  readonly go = output<number>();

  protected readonly row = ROW;
  protected readonly list = phaseList;
  protected readonly tasks = taskCount;
  /** A linha sob o ponteiro ou com o foco: as ligações dela se destacam. */
  protected readonly near = signal<number | null>(null);
  protected readonly lanes = computed(() => phaseLanes(this.phases()));
  protected readonly gap = computed(() => laneGap(this.lanes().count));
  protected readonly width = computed(() => (this.lanes().count - 1) * this.gap() + 2 * RADIUS);
  protected readonly links = computed(() => {
    const { lanes, links } = this.lanes();
    const gap = this.gap();
    return links.map(({ from, to }) => {
      const [x1, x2] = [lanes[from]! * gap + RADIUS, lanes[to]! * gap + RADIUS];
      const [y1, y2] = [from * ROW + ROW / 2 + RADIUS, to * ROW + ROW / 2 - RADIUS];
      const turn = y2 - (ROW - 2 * RADIUS);
      return { from, to, path: x1 === x2 ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}V${turn}C${x1} ${y2 - 4} ${x2} ${turn + 4} ${x2} ${y2}` };
    });
  });
  protected readonly total = computed(() => {
    const phases = this.phases();
    const tasks = phases.flatMap((p) => p.waves.flat()).length;
    const free = phases.filter((p) => !p.dependsOn.length).length;
    return `${phases.length} fases · ${tasks === 1 ? '1 tarefa' : `${tasks} tarefas`} · ${free === 1 ? '1 pode começar já' : `${free} podem começar já`}`;
  });
}
