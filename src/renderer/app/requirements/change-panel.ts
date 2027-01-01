import { Component, computed, effect, ElementRef, inject, Injector, input, output, signal, untracked } from '@angular/core';
import type { RequirementChange, RequirementSnapshot, RequirementsChangeView, SpeechQuote } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { clockSeconds, formatDate, meetingName } from '../core/format';
import { icons } from '../core/icons';
import { newBudget, pairWords } from '../../../shared/word-diff';
import { Words } from '../core/words';
import { Workspace } from '../core/workspace';
import type { TimeRef } from '../project/markdown-view';
import { holdFocus, PendingState } from './pending-state';

/** O que mudou desde a versão aprovada, para mandar ao cliente e aprovar de uma vez (ADR-0037). */
@Component({
  selector: 'app-change-panel',
  imports: [Words],
  template: `
    @if (view(); as v) {
      @if (v.approved && (v.problem || v.items.length || v.others.length)) {
        <section data-testid="change" aria-label="Mudança para aprovar">
          <h3 tabindex="-1">
            Mudança para aprovar
            @if (v.items.length; as count) {
              <span data-testid="change-count">{{ count === 1 ? '1 requisito' : count + ' requisitos' }}</span>
            }
          </h3>

          @if (v.problem) {
            <p class="problema">{{ v.problem }}</p>
          }
          @if (state.failed(); as f) {
            <div class="erro" role="alert" data-testid="pending-error">
              <span>{{ f.text }}</span>
              <button class="btn" [disabled]="state.busy() || locked()" (click)="f.retry()">Tentar de novo</button>
            </div>
          }
          @for (item of v.items; track item.id) {
            <div class="item" data-testid="change-item">
              <div class="cabeca">
                <span class="id">{{ item.id }}</span>
                <span class="caption">{{ kind(item) }}</span>
              </div>
              @if (onlySpeech(item)) {
                <p>{{ item.after?.text }}</p>
                <p class="fraco">O texto não mudou, só a fala de origem.</p>
              } @else {
                @let w = words().get(item);
                <dl>
                  @if (item.before; as before) {
                    <dt>Antes</dt>
                    <dd class="fraco" data-testid="change-before">
                      @if (w?.before; as s) {<app-words [segments]="s" [removed]="true" />} @else {{{ before.text }}}
                      @if (item.after && criteriaChanged(item)) {
                        <ul>
                          @for (c of before.criteria; track $index) {
                            <li>@if (w?.removed?.[$index]; as s) {<app-words [segments]="s" [removed]="true" />} @else {{{ c }}}</li>
                          }
                        </ul>
                      }
                    </dd>
                  }
                  @if (item.after; as after) {
                    <dt>{{ item.before ? 'Depois' : 'Novo' }}</dt>
                    <dd data-testid="change-after">
                      @if (w?.after; as s) {<app-words [segments]="s" />} @else {{{ after.text }}}
                      @if (criteriaChanged(item)) {
                        <ul>
                          @for (c of after.criteria; track $index) {
                            <li>@if (w?.added?.[$index]; as s) {<app-words [segments]="s" />} @else {{{ c }}}</li>
                          }
                        </ul>
                      }
                    </dd>
                  }
                  @if (item.reason) {
                    <dt>Motivo</dt>
                    <dd>{{ item.reason }}</dd>
                  }
                </dl>
              }
              @if (item.speech; as s) {
                <p class="fala fraco" data-testid="change-speech">
                  @if (s.quote) {
                    “{{ s.quote }}”
                  }
                  <span class="quem">
                    {{ who(s) }}
                    <button class="tempo" data-testid="change-time" [title]="'Ouvir a reunião de ' + s.time" (click)="time.emit({ seconds: seconds(s.time), meeting: s.meeting })">
                      <svg viewBox="0 0 24 24"><path [attr.d]="icons.play" /></svg>{{ s.time }}
                    </button>
                  </span>
                </p>
              } @else {
                <p class="fala problema" data-testid="change-no-speech">Nenhuma fala nova explica esta mudança.</p>
              }
              <div class="acoes">
                <button
                  class="btn"
                  data-testid="change-withdraw"
                  title="O item volta à versão aprovada; os outros ficam"
                  [disabled]="state.busy() || locked()"
                  (click)="withdraw(item.id)"
                >
                  Tirar da mudança
                </button>
              </div>
            </div>
          }
          @if (v.others.length) {
            <ul class="outros fraco" data-testid="change-others">
              @for (other of v.others; track $index) {
                <li>{{ other }}</li>
              }
            </ul>
          }
          @if (!v.problem) {
            <div class="pe">
              <p class="fraco">
                @if (saved(); as file) {
                  <span data-testid="change-saved" [title]="file">PDF da mudança salvo.</span>
                } @else {
                  Comparado com a versão aprovada por {{ v.approved.by }}, {{ formatDate(v.approved.date) }}. O cliente aprova tudo junto: se ele recusar um item, tire-o e exporte de novo.
                }
              </p>
              <button class="btn btn-ghost" data-testid="change-export" [disabled]="state.busy() || locked()" (click)="exportPdf()">Exportar PDF da mudança</button>
            </div>
          }
        </section>
      }
    }
  `,
  styleUrls: ['./speech.css', './pending.css'],
  styles: `
    ul {
      padding-left: 18px;
    }
    dd[data-testid='change-after'] {
      --word-bg: var(--accent-subtle);
      --word-ink: var(--accent-ink);
    }
    .cabeca {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      margin-bottom: var(--space-1);
    }
    .id {
      font: 500 12px/18px var(--font-mono);
    }
    dl {
      display: grid;
      grid-template-columns: 56px 1fr;
      gap: var(--space-2) var(--space-3);
    }
    dt {
      color: var(--text-muted);
      font: var(--font-ui);
      line-height: inherit;
    }
    .fala {
      margin-top: var(--space-2);
    }
    .outros li {
      margin-left: 18px;
    }
    .outros {
      padding-block: var(--space-3);
      border-top: 1px solid var(--hair);
      font: var(--font-ui);
    }
    .pe p {
      font: var(--font-ui);
    }
  `,
})
export class ChangePanel {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly state = new PendingState();
  protected readonly icons = icons;
  protected readonly formatDate = formatDate;
  protected readonly seconds = clockSeconds;

  readonly projectId = input.required<string>();
  /** Muda quando os arquivos da etapa podem ter mudado. */
  readonly revision = input<unknown>(0);
  /** O agente está mexendo nos requisitos: tirar um item agora atropelaria o trabalho dele. */
  readonly locked = input(false);
  /** Um item voltou à versão aprovada: o documento e as versões mudaram. */
  readonly changed = output<void>();
  /** Pediram um trecho de reunião. */
  readonly time = output<TimeRef>();

  protected readonly view = signal<RequirementsChangeView | null>(null);
  protected readonly saved = signal<string | null>(null);
  /** Requisitos por aprovar; uma mudança que não é de item (ou um arquivo com problema) conta como um. */
  readonly pending = computed(() => {
    const v = this.view();
    return v?.approved && (v.problem || v.items.length || v.others.length) ? v.items.length || 1 : 0;
  });
  /** As palavras que mudaram no texto e nos critérios de cada item. */
  protected readonly words = computed(() => {
    const budget = newBudget();
    return new Map(
      (this.view()?.items ?? []).map((item) => {
        const { before, after } = item;
        const text = before && after ? pairWords([before.text], [after.text], budget) : null;
        const criteria = before && after ? pairWords(before.criteria, after.criteria, budget) : null;
        return [item, { before: text?.removed[0], after: text?.added[0], removed: criteria?.removed, added: criteria?.added }];
      }),
    );
  });
  /** Lido, sem nada por decidir e sem aviso na tela. */
  readonly clear = computed(() => !!this.view() && !this.pending());

  constructor() {
    effect(() => {
      const id = this.projectId();
      untracked(() => {
        this.state.reset(id);
        this.view.set(null);
      });
    });
    effect(() => {
      const id = this.projectId();
      this.revision();
      untracked(() => {
        this.saved.set(null);
        void this.ws.run(() =>
          this.state.load(
            () => this.api.artifacts.requirementsChange(id),
            (view) => id === this.projectId() && this.view.set(view),
          ),
        );
      });
    });
  }

  protected kind(item: RequirementChange): string {
    return item.before ? (item.after ? 'mudou' : 'saiu') : 'entrou';
  }

  protected criteriaChanged({ before, after }: RequirementChange): boolean {
    const key = (s: RequirementSnapshot | null) => JSON.stringify(s?.criteria);
    return key(before) !== key(after);
  }

  protected onlySpeech(item: RequirementChange): boolean {
    return !!item.before && item.before.text === item.after?.text && !this.criteriaChanged(item);
  }

  protected who(speech: SpeechQuote): string {
    return [speech.speaker, meetingName(speech.meeting)].filter(Boolean).join(', ');
  }

  protected async withdraw(itemId: string): Promise<void> {
    if (this.locked()) return;
    const id = this.projectId();
    const restore = holdFocus(this.host.nativeElement, this.injector, '[data-testid="change-withdraw"]', 'h3');
    this.saved.set(null);
    await this.state.save(
      'tirar o item da mudança',
      () => this.api.artifacts.withdrawChange(id, itemId),
      (view) => {
        if (id !== this.projectId()) return;
        this.view.set(view);
        this.changed.emit();
      },
      () => this.withdraw(itemId),
    );
    restore();
  }

  protected async exportPdf(): Promise<void> {
    if (this.locked()) return;
    const id = this.projectId();
    this.saved.set(null);
    await this.state.save(
      'exportar o PDF',
      () => this.api.artifacts.exportRequirementsChange(id),
      (file) => id === this.projectId() && this.saved.set(file),
      () => this.exportPdf(),
      false,
    );
  }
}
