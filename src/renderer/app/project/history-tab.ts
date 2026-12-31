import { afterNextRender, Component, computed, effect, ElementRef, inject, Injector, input, linkedSignal, output, untracked } from '@angular/core';
import type { DiffFile, StageId, StageVersion } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { formatDate, humanizeMeetingIds } from '../core/format';
import { Workspace } from '../core/workspace';
import { VersionDiff } from './version-diff';

/** As versões da etapa aberta, na aba Histórico: o que cada uma mudou e a volta a uma delas. */
@Component({
  selector: 'app-history-tab',
  imports: [VersionDiff],
  template: `
    <ol>
      @for (version of versions(); track version.hash; let first = $first; let i = $index) {
        <li data-testid="stage-version">
          <span class="ponto" [class.atual]="first" aria-hidden="true"></span>
          <div class="versao">
            <button
              class="linha"
              data-testid="version-diff"
              [attr.aria-expanded]="open() === version.hash"
              [disabled]="busy()"
              [title]="formatDate(version.date) + ' · commit ' + version.hash.slice(0, 7)"
              (click)="toggle(version)"
            >
              <span class="topo">
                <b>Versão {{ versions().length - i }}</b>
                @if (first) {
                  <span class="selo">atual</span>
                }
                @if (version.approval; as a) {
                  <span class="caption" [title]="'Aprovada por ' + a.by + ', ' + formatDate(a.date)">aprovada</span>
                }
              </span>
              <span class="msg">{{ humanize(version.message) }}, {{ formatDate(version.date) }}</span>
            </button>
            @if (open() === version.hash) {
              <div class="aberta">
                @if (files(); as changed) {
                  <app-version-diff [files]="changed" />
                } @else {
                  <p class="caption">Lendo as mudanças…</p>
                }
                @if (!first) {
                  <button
                    class="btn"
                    data-testid="version-restore"
                    [disabled]="busy() || agentBusy()"
                    [attr.aria-describedby]="agentBusy() ? 'historico-agente' : refusal() ? 'historico-recusa' : null"
                    title="Volta o documento a esta versão; a atual continua no histórico"
                    (click)="askRestore(version)"
                  >
                    Voltar para esta versão
                  </button>
                  @if (agentBusy()) {
                    <p class="caption espera" id="historico-agente" data-testid="restore-blocked">O agente está trabalhando neste projeto. Espere ele terminar para voltar a uma versão.</p>
                  } @else if (refusal()) {
                    <p class="erro recusa" id="historico-recusa" role="alert" data-testid="restore-refused">{{ refusal() }}</p>
                  }
                }
              </div>
            }
          </div>
        </li>
      }
    </ol>
    @if (loaded() && !versions().length) {
      <p class="vazio">Nenhuma versão ainda.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 22px 20px;
    }
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 12px 1fr;
      gap: var(--space-2);
    }
    .ponto {
      width: 9px;
      height: 9px;
      margin-top: 14px;
      border-radius: 50%;
      box-shadow: inset 0 0 0 1.5px var(--border-strong);
    }
    .ponto.atual {
      background: var(--accent);
      box-shadow: none;
    }
    .versao {
      min-width: 0;
    }
    .linha {
      display: flex;
      flex-direction: column;
      gap: 2px;
      width: 100%;
      padding: 9px 10px;
      border: 0;
      border-radius: var(--radius-lg);
      background: transparent;
      color: var(--text);
      font: var(--font-ui);
      text-align: left;
      cursor: pointer;
    }
    .linha:hover:not(:disabled),
    .linha[aria-expanded='true'] {
      background: var(--hover);
      --text-subtle: var(--text-muted);
    }
    .linha:disabled {
      cursor: default;
      opacity: 0.6;
    }
    .topo {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-variant-numeric: tabular-nums;
    }
    .selo {
      padding: 0 6px;
      border-radius: var(--radius-sm);
      background: var(--accent-subtle);
      color: var(--accent-ink);
      font: var(--font-caption);
    }
    .msg {
      color: var(--text-muted);
      font: var(--font-caption);
      overflow-wrap: anywhere;
    }
    .aberta {
      margin: 2px 0 var(--space-3);
      padding: var(--space-1) 10px;
    }
    .espera {
      margin: var(--space-2) 0 0;
      color: var(--text-muted);
    }
    .recusa {
      margin-top: var(--space-2);
    }
    .vazio {
      margin: var(--space-6) 0;
      color: var(--text-muted);
      text-align: center;
    }
  `,
})
export class HistoryTab {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly formatDate = formatDate;
  protected readonly humanize = humanizeMeetingIds;

  readonly projectId = input.required<string>();
  readonly stage = input.required<StageId>();
  readonly versions = input.required<StageVersion[]>();
  /** Antes da primeira leitura, "Nenhuma versão" seria um palpite. */
  readonly loaded = input(false);
  readonly busy = input(false);
  /** A última volta aconteceu. A lista não serve de sinal: uma versão nova pode vir de fora durante a recusa. */
  readonly restored = input(false);
  /** Um agente escreve na etapa aberta. Se for noutra, quem recusa a volta é o processo principal. */
  readonly agentBusy = input(false);
  readonly restore = output<StageVersion>();

  private readonly key = computed(() => `${this.projectId()}/${this.stage()}`);
  /** A versão expandida e o que ela mudou; outra etapa começa fechada. */
  protected readonly open = linkedSignal({ source: this.key, computation: (): string | null => null });
  protected readonly files = linkedSignal({ source: this.key, computation: (): DiffFile[] | null => null });
  /** Por que a última volta não aconteceu: a tela não prevê tudo o que o processo principal recusa. */
  protected readonly refusal = linkedSignal({ source: () => [this.key(), this.open()], computation: (): string | null => null });
  /** A volta pedida: onde e para qual versão. */
  private asked: { key: string; version: string } | null = null;

  constructor() {
    // O botão clicado some ou fica travado durante a volta: o foco de teclado não pode sumir com ele.
    effect(() => {
      if (this.busy() || this.asked === null) return;
      const asked = this.asked;
      this.asked = null;
      untracked(() => {
        const done = this.restored();
        const here = this.key() === asked.key && this.open() === asked.version;
        if (done && here) this.open.set(null);
        else if (!done && here && this.host.nativeElement.offsetParent !== null) {
          // O aviso flutuante fica longe do botão: a recusa passa para baixo dele. Se a pessoa saiu dali, fica no aviso.
          this.refusal.set(this.ws.error());
          this.ws.error.set(null);
        }
        afterNextRender(
          () => {
            const host = this.host.nativeElement;
            if (document.activeElement !== document.body && !host.contains(document.activeElement)) return;
            host.querySelector<HTMLElement>(done ? '.linha' : '[data-testid="version-restore"]')?.focus();
          },
          { injector: this.injector },
        );
      });
    });
  }

  protected async toggle(version: StageVersion): Promise<void> {
    const opening = this.open() !== version.hash;
    this.open.set(opening ? version.hash : null);
    this.files.set(null);
    if (!opening) return;
    const key = this.key();
    const wanted = () => key === this.key() && this.open() === version.hash;
    const read = await this.ws.run(async () => {
      const files = await this.api.projects.diff(this.projectId(), this.stage(), version.hash);
      if (wanted()) this.files.set(files);
    });
    if (read === false && wanted()) this.open.set(null);
  }

  protected askRestore(version: StageVersion): void {
    this.asked = { key: this.key(), version: version.hash };
    this.refusal.set(null);
    this.restore.emit(version);
  }
}
