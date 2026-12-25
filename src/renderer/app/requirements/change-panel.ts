import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import type { RequirementChange, RequirementSnapshot, RequirementsChangeView, SpeechQuote } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { clockSeconds, formatDate, meetingName } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import type { TimeRef } from '../project/markdown-view';

/** O que mudou desde a versão aprovada, para mandar ao cliente e aprovar de uma vez (ADR-0037). */
@Component({
  selector: 'app-change-panel',
  template: `
    @if (view(); as v) {
      @if (v.approved && (v.problem || v.items.length || v.others.length)) {
        <details class="painel" data-testid="change" [open]="open()" (toggle)="open.set($any($event.target).open)">
          <summary>
            <span class="titulo">Mudança para aprovar</span>
            <span class="caption" data-testid="change-count">{{ v.items.length === 1 ? '1 requisito' : v.items.length + ' requisitos' }}</span>
            <svg class="icon seta" viewBox="0 0 24 24"><path [attr.d]="icons.chevronDown" /></svg>
          </summary>

          @if (v.problem) {
            <p class="problema">{{ v.problem }}</p>
          }
          @for (item of v.items; track item.id) {
            <div class="item" data-testid="change-item">
              <div class="cabeca">
                <span class="id">{{ item.id }}</span>
                <span class="caption">{{ kind(item) }}</span>
                <button
                  class="btn btn-ghost"
                  data-testid="change-withdraw"
                  title="O item volta à versão aprovada; os outros ficam"
                  [disabled]="busy() || locked()"
                  (click)="withdraw(item.id)"
                >
                  Tirar da mudança
                </button>
              </div>
              @if (onlySpeech(item)) {
                <p>{{ item.after?.text }}</p>
                <p class="fraco">O texto não mudou, só a fala de origem.</p>
              } @else {
                <dl>
                  @if (item.before; as before) {
                    <dt>Antes</dt>
                    <dd class="fraco" data-testid="change-before">
                      {{ before.text }}
                      @if (item.after && criteriaChanged(item)) {
                        <ul>
                          @for (c of before.criteria; track $index) {
                            <li>{{ c }}</li>
                          }
                        </ul>
                      }
                    </dd>
                  }
                  @if (item.after; as after) {
                    <dt>{{ item.before ? 'Depois' : 'Novo' }}</dt>
                    <dd data-testid="change-after">
                      {{ after.text }}
                      @if (criteriaChanged(item)) {
                        <ul>
                          @for (c of after.criteria; track $index) {
                            <li>{{ c }}</li>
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
              <button class="btn btn-ghost" data-testid="change-export" [disabled]="busy() || locked()" (click)="exportPdf()">Exportar PDF da mudança</button>
            </div>
          }
        </details>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .painel {
      border-top: 1px solid var(--hair);
    }
    summary {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-height: 44px;
      list-style: none;
      cursor: pointer;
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
    dl,
    dd,
    ul {
      margin: 0;
      font: var(--font-body);
    }
    ul {
      padding-left: 18px;
    }
    .fraco {
      color: var(--text-muted);
    }
    .problema {
      color: var(--warning);
      font: var(--font-ui);
    }
    .item {
      padding: var(--space-2) 0 var(--space-3);
      border-top: 1px solid var(--hair);
    }
    .cabeca,
    .pe {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }
    .cabeca .btn {
      margin: 0 -10px 0 auto;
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
    .outros {
      padding-block: var(--space-3);
      border-top: 1px solid var(--hair);
      font: var(--font-ui);
    }
    .pe {
      padding: var(--space-2) 0;
      border-top: 1px solid var(--hair);
    }
    .pe p {
      flex: 1;
      font: var(--font-ui);
    }
    .pe .btn {
      flex: none;
    }
  `,
})
export class ChangePanel {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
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
  protected readonly open = signal(true);
  protected readonly busy = signal(false);
  protected readonly saved = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.projectId();
      untracked(() => {
        this.view.set(null);
        this.open.set(true);
      });
    });
    effect(() => {
      const id = this.projectId();
      this.revision();
      untracked(() => {
        this.saved.set(null);
        void this.ws.run(async () => {
          const view = await this.api.artifacts.requirementsChange(id);
          if (id === this.projectId()) this.view.set(view);
        });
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
    const id = this.projectId();
    this.busy.set(true);
    this.saved.set(null);
    await this.ws.run(async () => {
      const view = await this.api.artifacts.withdrawChange(id, itemId);
      if (id !== this.projectId()) return;
      this.view.set(view);
      this.changed.emit();
    });
    this.busy.set(false);
  }

  protected async exportPdf(): Promise<void> {
    const id = this.projectId();
    this.busy.set(true);
    this.saved.set(null);
    await this.ws.run(async () => {
      const file = await this.api.artifacts.exportRequirementsChange(id);
      if (id === this.projectId()) this.saved.set(file);
    });
    this.busy.set(false);
  }
}
