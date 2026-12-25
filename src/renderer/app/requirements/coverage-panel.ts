import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import type { CoverageDecision, CoverageGap, CoverageView } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { clockSeconds, meetingName } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import type { TimeRef } from '../project/markdown-view';

/** As falas com um pedido que nenhum requisito atende: a pessoa pede o requisito ou descarta (ADR-0036). */
@Component({
  selector: 'app-coverage-panel',
  template: `
    @if (view(); as v) {
      @if (v.ready) {
        <details class="painel" data-testid="coverage" [open]="open()" (toggle)="open.set($any($event.target).open)">
          <summary>
            <span class="titulo">Falas sem requisito</span>
            @if (v.searched) {
              <span class="caption" data-testid="coverage-count">{{ v.gaps.length || 'nenhuma' }}</span>
            }
            <svg class="icon seta" viewBox="0 0 24 24"><path [attr.d]="icons.chevronDown" /></svg>
          </summary>

          @if (v.problems.length) {
            <ul class="problemas" data-testid="coverage-problems">
              @for (problem of v.problems; track $index) {
                <li>{{ problem }}</li>
              }
            </ul>
          }

          @for (gap of v.gaps; track key(gap)) {
            <div class="fala" data-testid="coverage-gap">
              <p class="pedido">{{ gap.request }}</p>
              <p class="fraco">
                “{{ gap.quote }}”
                <span class="quem">
                  {{ gap.speaker }}, {{ meetingName(gap.meeting) }}
                  <button class="tempo" data-testid="coverage-time" [title]="'Ouvir a reunião de ' + gap.time" (click)="time.emit({ seconds: seconds(gap.time), meeting: gap.meeting })">
                    <svg viewBox="0 0 24 24"><path [attr.d]="icons.play" /></svg>{{ gap.time }}
                  </button>
                </span>
              </p>
              <div class="acoes">
                <label>
                  <input type="checkbox" data-testid="coverage-pick" [checked]="picked().has(key(gap))" [disabled]="busy()" (change)="toggle(gap)" />
                  {{ gap.asked ? 'Pedir de novo' : 'Criar requisito' }}
                </label>
                @if (gap.asked) {
                  <span class="caption" data-testid="coverage-asked">já pedido ao agente</span>
                }
                <button class="btn btn-ghost" data-testid="coverage-dismiss" [disabled]="busy()" (click)="decide([gap], 'nao')">Não é requisito</button>
              </div>
            </div>
          }

          <div class="pe">
            <p class="fraco">
              @if (!v.searched) {
                O agente relê as reuniões e lista o que alguém pediu e nenhum requisito atende.
              } @else if (!v.gaps.length) {
                Nenhuma fala por decidir.
              }
            </p>
            <button class="btn btn-ghost" data-testid="coverage-search" [disabled]="!canAsk() || busy()" (click)="search()">
              {{ v.searched ? 'Procurar de novo' : 'Procurar' }}
            </button>
            @if (chosen().length; as count) {
              <button class="btn btn-primary" data-testid="coverage-ask" [disabled]="!canAsk() || busy()" (click)="create()">
                {{ count === 1 ? 'Pedir 1 requisito' : 'Pedir ' + count + ' requisitos' }}
              </button>
            }
          </div>

          @if (v.dismissed.length) {
            <details class="descartadas">
              <summary class="caption">Descartadas · {{ v.dismissed.length }}</summary>
              @for (gap of v.dismissed; track key(gap)) {
                <div class="descartada" data-testid="coverage-dismissed">
                  <span class="fraco" [title]="gap.quote">{{ gap.request }}</span>
                  <button class="btn btn-ghost" data-testid="coverage-undo" [disabled]="busy()" (click)="decide([gap], null)">Voltar à lista</button>
                </div>
              }
            </details>
          }
        </details>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    :host:has(.painel) {
      margin-bottom: var(--space-6);
    }
    .painel {
      border-top: 1px solid var(--hair);
      border-bottom: 1px solid var(--hair);
    }
    summary {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      list-style: none;
      cursor: pointer;
    }
    .painel > summary {
      min-height: 44px;
    }
    .titulo {
      flex: 1;
      font: 500 14px/20px var(--font-sans);
    }
    .seta {
      color: var(--text-subtle);
      transition: transform var(--motion-fast) var(--motion-easing);
    }
    [open] > summary .seta {
      transform: rotate(180deg);
    }
    p,
    ul {
      margin: 0;
      font: var(--font-body);
    }
    .fraco {
      color: var(--text-muted);
    }
    .problemas {
      padding: 0 0 var(--space-3) 18px;
      color: var(--warning);
      font: var(--font-ui);
    }
    .fala {
      padding: var(--space-3) 0 var(--space-2);
      border-top: 1px solid var(--hair);
    }
    .pedido {
      margin-bottom: var(--space-1);
      font-weight: 500;
    }
    .quem {
      display: block;
      font: var(--font-ui);
    }
    .tempo {
      padding: 1px 6px;
      border: 0;
      border-radius: var(--radius-sm);
      background: var(--hover);
      color: var(--text-muted);
      font: 400 12px/18px var(--font-mono);
      cursor: pointer;
    }
    .tempo:hover {
      background: var(--selected);
      color: var(--text);
    }
    .tempo svg {
      width: 10px;
      height: 10px;
      margin-right: 3px;
      fill: currentColor;
    }
    .acoes,
    .pe,
    .descartada {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }
    .acoes {
      margin-top: var(--space-1);
      font: var(--font-ui);
    }
    .acoes label {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      cursor: pointer;
    }
    .acoes input {
      margin: 0;
      accent-color: var(--accent);
    }
    .acoes .btn {
      margin: 0 -10px 0 auto;
    }
    .pe {
      padding: var(--space-2) 0;
      border-top: 1px solid var(--hair);
    }
    .pe p,
    .descartada span {
      flex: 1;
    }
    .pe .btn,
    .descartada .btn {
      flex: none;
    }
    .descartadas {
      padding-bottom: var(--space-2);
    }
    .descartadas summary {
      min-height: 32px;
    }
  `,
})
export class CoveragePanel {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  protected readonly icons = icons;
  protected readonly meetingName = meetingName;
  protected readonly seconds = clockSeconds;

  readonly projectId = input.required<string>();
  /** Muda quando os arquivos da etapa podem ter mudado. */
  readonly revision = input<unknown>(0);
  /** A conversa ao lado é a desta etapa. */
  readonly canAsk = input(false);
  /** Um pedido pronto para a conversa enviar. */
  readonly ask = output<string>();
  /** Pediram um trecho de reunião. */
  readonly time = output<TimeRef>();

  protected readonly view = signal<CoverageView | null>(null);
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  /** As falas marcadas para virar requisito, num pedido só: a conversa roda uma execução por vez. */
  protected readonly picked = signal<ReadonlySet<string>>(new Set());
  protected readonly chosen = computed(() => this.view()?.gaps.filter((gap) => this.picked().has(this.key(gap))) ?? []);

  constructor() {
    effect(() => {
      this.projectId();
      untracked(() => {
        this.view.set(null);
        this.picked.set(new Set());
        this.open.set(false);
      });
    });
    effect(() => {
      const id = this.projectId();
      this.revision();
      untracked(() => {
        void this.ws.run(async () => {
          const view = await this.api.artifacts.coverage(id);
          if (id === this.projectId()) this.view.set(view);
        });
      });
    });
  }

  protected key(gap: CoverageGap): string {
    return `${gap.meeting} ${gap.time}`;
  }

  protected toggle(gap: CoverageGap): void {
    this.picked.update((picked) => {
      const next = new Set(picked);
      if (!next.delete(this.key(gap))) next.add(this.key(gap));
      return next;
    });
  }

  protected search(): void {
    this.ask.emit('/cobertura Procure as falas que nenhum requisito atende.');
  }

  protected async create(): Promise<void> {
    const gaps = this.chosen();
    if (!(await this.decide(gaps, 'criar'))) return;
    this.picked.set(new Set());
    const lines = gaps.map((gap) => `- ${gap.speaker}, reunião ${gap.meeting} ${gap.time}: ${gap.request}`);
    this.ask.emit(
      `/requisitos Estas falas têm um pedido que nenhum requisito atende. Crie um item para cada uma, com a própria fala como origem, ou uma pergunta em aberto se faltar informação. Não mude os outros itens.\n${lines.join('\n')}`,
    );
  }

  /** Grava a decisão e mostra a lista nova. Devolve se deu certo. */
  protected async decide(gaps: readonly CoverageGap[], decision: CoverageDecision | null): Promise<boolean> {
    const id = this.projectId();
    let done = false;
    this.busy.set(true);
    await this.ws.run(async () => {
      const view = await this.api.artifacts.decideCoverage(id, gaps.map(({ meeting, time }) => ({ meeting, time })), decision);
      if (id !== this.projectId()) return;
      this.view.set(view);
      done = true;
    });
    this.busy.set(false);
    return done;
  }
}
