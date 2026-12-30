import { Component, computed, effect, ElementRef, inject, Injector, input, output, signal, untracked } from '@angular/core';
import type { AgendaItemView, AgendaKind, AgendaView } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { clockSeconds, formatDate, meetingName } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import type { TimeRef } from '../project/markdown-view';
import { holdFocus, PendingState } from './pending-state';

const KINDS: Record<AgendaKind, string> = { pergunta: 'Pergunta', pendencia: 'Pendência', fala: 'Fala sem requisito' };

/** A pauta da próxima reunião: monta, mostra o que já foi respondido, copia e exporta (ADR-0043). */
@Component({
  selector: 'app-agenda-panel',
  template: `
    @if (view(); as v) {
      <section data-testid="agenda" aria-label="Próxima reunião">
        <h3 tabindex="-1">
          Próxima reunião
          @if (v.built) {
            <span data-testid="agenda-count">{{ open() || 'nada em aberto' }}</span>
          }
        </h3>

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

        @if (state.failed(); as f) {
          <div class="erro" role="alert" data-testid="pending-error">
            <span>{{ f.text }}</span>
            <button class="btn" [disabled]="state.busy()" (click)="f.retry()">Tentar de novo</button>
          </div>
        }

        @for (item of v.items; track item.key) {
          <div class="item" data-testid="agenda-item" [attr.data-status]="item.status">
            <p class="titulo-item texto" [class.feito]="done(item)">{{ item.text }}</p>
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
              <button class="btn" data-testid="agenda-mark" [disabled]="state.busy()" (click)="mark(item)">
                {{ done(item) ? 'Reabrir' : 'Marcar como resolvido' }}
              </button>
              <span class="caption" data-testid="agenda-status">{{ kinds[item.kind] }} · {{ statusLabel(item) }}</span>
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
          <button class="btn btn-ghost" data-testid="agenda-build" [disabled]="v.broken || state.busy()" (click)="build()">
            {{ v.built ? 'Montar de novo' : 'Montar pauta' }}
          </button>
          @if (v.markdown; as markdown) {
            <button class="btn btn-ghost" data-testid="agenda-copy" [disabled]="state.busy()" (click)="copy(markdown)">Copiar pauta</button>
            <button class="btn btn-ghost" data-testid="agenda-export" [disabled]="state.busy() || !open()" (click)="exportPdf()">Exportar PDF</button>
          }
        </div>
      </section>
    }
  `,
  styleUrls: ['./speech.css', './pending.css'],
  styles: `
    .estado {
      padding-bottom: var(--space-3);
    }
    .feito {
      color: var(--text-muted);
      text-decoration: line-through;
    }
  `,
})
export class AgendaPanel {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly state = new PendingState();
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
  protected readonly copied = signal(false);
  /** Onde o último PDF da pauta foi salvo. */
  protected readonly saved = signal<string | null>(null);
  /** Perguntas e pendências por resolver: as falas já contam na cobertura. */
  readonly pending = computed(() => this.view()?.items.filter((item) => item.kind !== 'fala' && !this.done(item)).length ?? 0);
  /** Lido, sem nada por decidir e sem aviso na tela. */
  readonly clear = computed(() => !!this.view() && !this.pending() && !this.view()!.problems.length && !this.state.failed());
  /** O que ainda entra no PDF. */
  protected readonly open = computed(() => this.view()?.items.filter((item) => !this.done(item)).length ?? 0);

  constructor() {
    effect(() => {
      const id = this.projectId();
      untracked(() => {
        this.state.reset(id);
        this.view.set(null);
        this.copied.set(false);
        this.saved.set(null);
      });
    });
    effect(() => {
      this.projectId();
      this.revision();
      untracked(() => void this.refresh());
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

  /** Decidir uma fala não muda as versões: quem abre a aba ou decide pede a releitura. */
  refresh(): Promise<unknown> {
    const id = this.projectId();
    return this.ws.run(() =>
      this.state.load(
        () => this.api.artifacts.agenda(id),
        (view) => id === this.projectId() && this.view.set(view),
      ),
    );
  }

  protected build(): Promise<unknown> {
    return this.change('montar a pauta', (id) => this.api.artifacts.buildAgenda(id), () => this.build());
  }

  protected mark(item: AgendaItemView): Promise<unknown> {
    const done = !this.done(item);
    return this.change('gravar a marcação', (id) => this.api.artifacts.markAgendaItem(id, item.key, done), () => this.mark(item));
  }

  protected async copy(markdown: string): Promise<void> {
    await this.ws.run(async () => {
      await navigator.clipboard.writeText(markdown);
      this.copied.set(true);
    });
  }

  protected async exportPdf(): Promise<void> {
    const id = this.projectId();
    this.copied.set(false);
    this.saved.set(null);
    await this.state.save(
      'exportar o PDF',
      () => this.api.artifacts.exportAgendaPdf(id),
      (file) => id === this.projectId() && this.saved.set(file),
      () => this.exportPdf(),
      false,
    );
  }

  private async change(what: string, call: (projectId: string) => Promise<AgendaView>, retry: () => unknown): Promise<void> {
    const id = this.projectId();
    const restore = holdFocus(this.host.nativeElement, this.injector, '[data-testid="agenda-mark"]', 'h3');
    this.copied.set(false);
    this.saved.set(null);
    await this.state.save(what, () => call(id), (view) => id === this.projectId() && this.view.set(view), retry);
    restore();
  }
}
