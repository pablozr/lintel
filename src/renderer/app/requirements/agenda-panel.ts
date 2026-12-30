import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import type { AgendaItemView, AgendaKind, AgendaView } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { clockSeconds, formatDate, meetingName } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import type { TimeRef } from '../project/markdown-view';

const KINDS: Record<AgendaKind, string> = { pergunta: 'Pergunta', pendencia: 'Pendência', fala: 'Fala sem requisito' };

/** A pauta da próxima reunião: monta, mostra o que já foi respondido, copia e exporta (ADR-0043). */
@Component({
  selector: 'app-agenda-panel',
  template: `
    @if (view(); as v) {
      <details class="painel" data-testid="agenda" [open]="open()" (toggle)="toggled($any($event.target).open)">
        <summary>
          <span class="titulo">Próxima reunião</span>
          @if (v.built) {
            <span class="caption" data-testid="agenda-count">{{ pending() || 'nada em aberto' }}</span>
          }
          <svg class="icon seta" viewBox="0 0 24 24"><path [attr.d]="icons.chevronDown" /></svg>
        </summary>

        @if (v.problems.length) {
          <ul class="problemas" data-testid="agenda-problems">
            @for (problem of v.problems; track $index) {
              <li>{{ problem }}</li>
            }
          </ul>
        }

        @if (v.built) {
          <p class="fraco estado" data-testid="agenda-state">
            Montada {{ formatDate(v.built.date) }}.
            @if (v.newMeeting) {
              Situação conferida com a reunião de {{ meetingName(v.newMeeting) }}.
            } @else {
              Sem reunião transcrita depois dela: o app ainda não confere o que foi respondido.
            }
          </p>
        }

        @for (item of v.items; track item.key) {
          <div class="fala" data-testid="agenda-item" [attr.data-status]="item.status">
            <p class="texto" [class.feito]="done(item)">{{ item.text }}</p>
            <p class="fraco">
              <span class="quem">
                @if (item.origin; as origin) {
                  {{ origin.speaker ? origin.speaker + ', ' : '' }}{{ meetingName(origin.meeting) }}
                  @if (origin.time; as at) {
                    <button class="tempo" data-testid="agenda-time" [title]="'Ouvir a reunião de ' + at" (click)="time.emit({ seconds: seconds(at), meeting: origin.meeting })">
                      <svg viewBox="0 0 24 24"><path [attr.d]="icons.play" /></svg>{{ at }}
                    </button>
                  } @else {
                    · sem fala de origem
                  }
                } @else {
                  sem fala de origem
                }
              </span>
            </p>
            <div class="acoes">
              <span class="caption" data-testid="agenda-status">{{ kinds[item.kind] }} · {{ statusLabel(item) }}</span>
              <button class="btn btn-ghost" data-testid="agenda-mark" [disabled]="busy()" (click)="mark(item)">
                {{ done(item) ? 'Reabrir' : 'Marcar como resolvido' }}
              </button>
            </div>
          </div>
        }

        @if (v.left) {
          <p class="fraco estado" data-testid="agenda-left">{{ v.left === 1 ? '1 item ficou' : v.left + ' itens ficaram' }} de fora para a pauta caber numa página.</p>
        }

        <div class="pe">
          <p class="fraco">
            @if (!v.built && !v.broken) {
              Junta as perguntas em aberto, as pendências da última ata e as falas sem requisito.
            } @else if (v.built && !v.items.length) {
              Nada em aberto.
            }
            @if (copied()) {
              <span role="status">Pauta copiada.</span>
            }
            @if (saved(); as file) {
              <span role="status" data-testid="agenda-saved" [title]="file">PDF salvo.</span>
            }
          </p>
          <button class="btn btn-ghost" data-testid="agenda-build" [disabled]="v.broken || busy()" (click)="build()">
            {{ v.built ? 'Montar de novo' : 'Montar pauta' }}
          </button>
          @if (v.markdown; as markdown) {
            <button class="btn btn-ghost" data-testid="agenda-copy" [disabled]="busy()" (click)="copy(markdown)">Copiar pauta</button>
            <button class="btn btn-ghost" data-testid="agenda-export" [disabled]="busy() || !pending()" (click)="exportPdf()">Exportar PDF</button>
          }
        </div>
      </details>
    }
  `,
  styleUrl: './speech.css',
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
    .estado {
      padding-bottom: var(--space-3);
    }
    .fala {
      padding: var(--space-3) 0 var(--space-2);
      border-top: 1px solid var(--hair);
    }
    .texto {
      margin-bottom: var(--space-1);
      font-weight: 500;
    }
    .feito {
      color: var(--text-muted);
      text-decoration: line-through;
    }
    .acoes,
    .pe {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }
    .pe {
      flex-wrap: wrap;
      justify-content: flex-end;
    }
    .acoes {
      justify-content: space-between;
      margin-top: var(--space-1);
    }
    .acoes .btn {
      margin: 0 -10px 0 auto;
    }
    .pe {
      padding: var(--space-2) 0;
      border-top: 1px solid var(--hair);
    }
    .pe p {
      flex: 1;
    }
    .pe .btn {
      flex: none;
    }
  `,
})
export class AgendaPanel {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  protected readonly icons = icons;
  protected readonly kinds = KINDS;
  protected readonly meetingName = meetingName;
  protected readonly formatDate = formatDate;
  protected readonly seconds = clockSeconds;

  readonly projectId = input.required<string>();
  /** Muda quando os arquivos da etapa podem ter mudado. */
  readonly revision = input<unknown>(0);
  /** Pediram um trecho de reunião. */
  readonly time = output<TimeRef>();

  protected readonly view = signal<AgendaView | null>(null);
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly copied = signal(false);
  /** Onde o último PDF da pauta foi salvo. */
  protected readonly saved = signal<string | null>(null);
  protected readonly pending = computed(() => this.view()?.items.filter((item) => !this.done(item)).length ?? 0);

  constructor() {
    effect(() => {
      this.projectId();
      untracked(() => {
        this.view.set(null);
        this.open.set(false);
        this.copied.set(false);
        this.saved.set(null);
      });
    });
    effect(() => {
      this.projectId();
      this.revision();
      untracked(() => void this.show((id) => this.api.artifacts.agenda(id)));
    });
  }

  protected done(item: AgendaItemView): boolean {
    return item.status === 'respondido' || item.status === 'resolvido';
  }

  protected statusLabel(item: AgendaItemView): string {
    if (item.manual) return this.done(item) ? 'Resolvido, marcado por você' : 'Reaberto por você';
    if (item.status === 'respondido') return 'Respondida';
    if (item.status === 'resolvido') return 'Resolvida';
    return item.status === 'desconhecido' ? 'Situação desconhecida' : 'Em aberto';
  }

  /** Decidir uma fala não muda as versões: relê ao abrir. */
  protected toggled(open: boolean): void {
    if (open === this.open()) return;
    this.open.set(open);
    if (open) void this.show((id) => this.api.artifacts.agenda(id));
  }

  protected build(): Promise<void> {
    return this.change((id) => this.api.artifacts.buildAgenda(id));
  }

  protected mark(item: AgendaItemView): Promise<void> {
    return this.change((id) => this.api.artifacts.markAgendaItem(id, item.key, !this.done(item)));
  }

  protected async copy(markdown: string): Promise<void> {
    await this.ws.run(async () => {
      await navigator.clipboard.writeText(markdown);
      this.copied.set(true);
    });
  }

  protected async exportPdf(): Promise<void> {
    const id = this.projectId();
    this.busy.set(true);
    this.copied.set(false);
    this.saved.set(null);
    await this.ws.run(async () => {
      const file = await this.api.artifacts.exportAgendaPdf(id);
      if (id === this.projectId()) this.saved.set(file);
    });
    this.busy.set(false);
  }

  private async change(call: (projectId: string) => Promise<AgendaView>): Promise<void> {
    this.busy.set(true);
    this.copied.set(false);
    this.saved.set(null);
    await this.show(call);
    this.busy.set(false);
  }

  private async show(call: (projectId: string) => Promise<AgendaView>): Promise<void> {
    const id = this.projectId();
    await this.ws.run(async () => {
      const view = await call(id);
      if (id === this.projectId()) this.view.set(view);
    });
  }
}
