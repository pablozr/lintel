import { Component, computed, DestroyRef, effect, ElementRef, inject, Injector, input, output, signal, untracked } from '@angular/core';
import type { CoverageDecision, CoverageGap, CoverageView } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { clockSeconds, meetingName } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import type { TimeRef } from '../project/markdown-view';
import { holdFocus, PendingState } from './pending-state';

/** As falas com um pedido que nenhum requisito atende: a pessoa pede o requisito ou descarta (ADR-0036). */
@Component({
  selector: 'app-coverage-panel',
  template: `
    @if (view(); as v) {
      @if (v.ready) {
        <section data-testid="coverage" aria-label="Falas da reunião sem requisito">
          <h3 tabindex="-1">
            Falas da reunião sem requisito
            @if (v.searched) {
              <span data-testid="coverage-count">{{ v.gaps.length || 'nenhuma' }}</span>
            }
          </h3>

          @if (v.problems.length) {
            <ul class="problemas" data-testid="coverage-problems">
              @for (problem of v.problems; track $index) {
                <li>{{ problem }}</li>
              }
            </ul>
          }
          @if (state.failed(); as f) {
            <div class="erro" role="alert" data-testid="pending-error">
              <span>{{ f.text }}</span>
              <button class="btn" [disabled]="state.busy()" (click)="f.retry()">Tentar de novo</button>
            </div>
          }
          @if (last(); as gap) {
            <div class="linha fraco" role="status">
              <span>“{{ gap.request }}” saiu da lista.</span>
              <button class="btn btn-ghost" data-testid="coverage-undo-last" [disabled]="state.busy()" (click)="decide([gap], null)">Desfazer</button>
            </div>
          }

          @for (gap of v.gaps; track key(gap)) {
            <div class="item" data-testid="coverage-gap">
              <p class="titulo-item">{{ gap.request }}</p>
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
                <label class="btn">
                  <input type="checkbox" data-testid="coverage-pick" [checked]="picked().has(key(gap))" [disabled]="state.busy()" (change)="toggle(gap)" />
                  {{ gap.asked ? 'Pedir de novo' : 'Criar requisito' }}
                </label>
                <button class="btn btn-ghost" data-testid="coverage-dismiss" [disabled]="state.busy()" (click)="decide([gap], 'nao')">Não é requisito</button>
                @if (gap.asked) {
                  <span class="caption" data-testid="coverage-asked">já pedido ao agente</span>
                }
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
            <button class="btn btn-ghost" data-testid="coverage-search" [disabled]="!canAsk() || state.busy()" (click)="search()">
              {{ v.searched ? 'Procurar de novo' : 'Procurar' }}
            </button>
            @if (chosen().length; as count) {
              <button class="btn btn-primary" data-testid="coverage-ask" [disabled]="!canAsk() || state.busy()" (click)="create()">
                {{ count === 1 ? 'Pedir 1 requisito' : 'Pedir ' + count + ' requisitos' }}
              </button>
            }
          </div>

          @if (v.dismissed.length) {
            <details class="descartadas">
              <summary class="caption">Descartadas · {{ v.dismissed.length }}</summary>
              @for (gap of v.dismissed; track key(gap)) {
                <div class="linha" data-testid="coverage-dismissed">
                  <span class="fraco" [title]="gap.quote">{{ gap.request }}</span>
                  <button class="btn btn-ghost" data-testid="coverage-undo" [disabled]="state.busy()" (click)="decide([gap], null)">Voltar à lista</button>
                </div>
              }
            </details>
          }
        </section>
      }
    }
  `,
  styleUrls: ['./speech.css', './pending.css'],
  styles: `
    label input {
      margin: 0;
    }
    .descartadas summary {
      min-height: 32px;
      line-height: 32px;
      cursor: pointer;
    }
  `,
})
export class CoveragePanel {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly state = new PendingState();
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
  /** Uma fala foi decidida: quem lista as pendências em outro lugar relê. */
  readonly decided = output<void>();

  protected readonly view = signal<CoverageView | null>(null);
  /** As falas marcadas para virar requisito, num pedido só: a conversa roda uma execução por vez. */
  protected readonly picked = signal<ReadonlySet<string>>(new Set());
  protected readonly chosen = computed(() => this.view()?.gaps.filter((gap) => this.picked().has(this.key(gap))) ?? []);
  /** A última descartada, com o "Desfazer" à mão. */
  protected readonly last = signal<CoverageGap | null>(null);
  /** Falas por decidir. */
  readonly pending = computed(() => (this.view()?.ready ? this.view()!.gaps.length : 0));
  /** Lido, sem nada por decidir e sem aviso na tela. */
  readonly clear = computed(() => {
    const v = this.view();
    return !!v && !(v.ready && (v.gaps.length || v.problems.length || this.state.failed()));
  });

  /** Saiu da etapa: a seção foi desmontada, mas uma gravação pode estar a caminho. */
  private gone = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.gone = true));
    effect(() => {
      const id = this.projectId();
      untracked(() => {
        this.state.reset(id);
        this.view.set(null);
        this.picked.set(new Set());
        this.last.set(null);
      });
    });
    effect(() => {
      this.projectId();
      this.revision();
      untracked(() => void this.load());
    });
  }

  protected load(): Promise<unknown> {
    const id = this.projectId();
    return this.ws.run(() =>
      this.state.load(
        () => this.api.artifacts.coverage(id),
        (view) => id === this.projectId() && this.view.set(view),
      ),
    );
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
    // O "Tentar de novo" pode vir com outra conversa aberta.
    if (!this.canAsk()) return;
    const gaps = this.chosen();
    // "Tentar de novo" depois de desmarcar tudo: não há mais o que tentar.
    if (!gaps.length) return this.state.failed.set(null);
    const id = this.projectId();
    let left = false;
    // Saiu da etapa durante a gravação: o pedido não chega ao agente, então a fala não pode ficar como já pedida.
    const undoIfLeft = async (view: CoverageView): Promise<CoverageView> => {
      left = this.gone || id !== this.projectId() || !this.canAsk();
      const fresh = gaps.filter((gap) => !gap.asked);
      return left && fresh.length ? this.write(id, fresh, null) : view;
    };
    if (!(await this.decide(gaps, 'criar', () => this.create(), undoIfLeft)) || left) return;
    this.picked.set(new Set());
    const lines = gaps.map((gap) => `- ${gap.speaker}, reunião ${gap.meeting} ${gap.time}: ${gap.request}`);
    this.ask.emit(
      `/requisitos Estas falas têm um pedido que nenhum requisito atende. Crie um item para cada uma, com a própria fala como origem, ou uma pergunta em aberto se faltar informação. Não mude os outros itens.\n${lines.join('\n')}`,
    );
  }

  /** Grava a decisão e mostra a lista nova. Devolve se deu certo. */
  protected async decide(
    gaps: readonly CoverageGap[],
    decision: CoverageDecision | null,
    retry: () => unknown = () => this.decide(gaps, decision),
    then: (view: CoverageView) => Promise<CoverageView> = async (view) => view,
  ): Promise<boolean> {
    const id = this.projectId();
    const restore = holdFocus(this.host.nativeElement, this.injector, '[data-testid="coverage-dismiss"]', '[data-testid="coverage-undo-last"]', 'h3');
    let done = false;
    await this.state.save(
      'gravar a decisão',
      async () => then(await this.write(id, gaps, decision)),
      (view) => {
        if (this.gone || id !== this.projectId()) return;
        this.view.set(view);
        this.last.set(decision === 'nao' ? gaps[0]! : null);
        this.decided.emit();
        done = true;
      },
      retry,
    );
    restore();
    return done;
  }

  private write(id: string, gaps: readonly CoverageGap[], decision: CoverageDecision | null): Promise<CoverageView> {
    return this.api.artifacts.decideCoverage(id, gaps.map(({ meeting, time }) => ({ meeting, time })), decision);
  }
}
