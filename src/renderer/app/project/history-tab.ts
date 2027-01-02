import { afterNextRender, Component, computed, effect, ElementRef, inject, Injector, input, linkedSignal, output, untracked } from '@angular/core';
import { type DiffFile, PROVIDERS, type StageId, type StageVersion } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { formatDate, humanizeMeetingIds } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import { VersionDiff } from './version-diff';

const SCOPE = /^(?:projeto|reunioes|ata|requisitos|arquitetura|roadmap): (?=\S)/;
/** O que sobra de `runCommitMessage`: a skill, numa palavra só, e o provedor. Frase escrita à mão não casa. */
const RUN = /^\S+ via (\S+)$/;

/** A mensagem do commit como título: sem a pasta, com o agente pelo nome e a versão pelo número, nunca pelo hash. */
export function describeVersion(message: string, versions: readonly StageVersion[]): string {
  const text = message.replace(SCOPE, '');
  const provider = PROVIDERS.find((p) => p.id === RUN.exec(text)?.[1]);
  if (provider && SCOPE.test(message)) return `Escrita pelo agente, com ${provider.label}`;
  const hash = /^volta para a versão ([0-9a-f]{7,40})$/.exec(text)?.[1];
  if (hash) {
    const index = versions.findIndex((v) => v.hash.startsWith(hash));
    return index < 0 ? 'Volta para uma versão anterior' : `Volta para a versão ${versions.length - index}`;
  }
  const title = humanizeMeetingIds(text);
  return title.charAt(0).toUpperCase() + title.slice(1);
}

/** As versões da etapa aberta, na aba Histórico: o que cada uma mudou e a volta a uma delas. */
@Component({
  selector: 'app-history-tab',
  imports: [VersionDiff],
  template: `
    <ol>
      @for (version of versions(); track version.hash; let first = $first; let i = $index) {
        <li data-testid="stage-version">
          <span class="marco" [class.atual]="first" [class.aprovada]="version.approval" [class.vale]="first && approved()" aria-hidden="true">
            @if (version.approval) {
              <svg viewBox="0 0 24 24"><path [attr.d]="icons.check" /></svg>
            }
          </span>
          <div class="versao">
            <button
              class="linha"
              data-testid="version-diff"
              [attr.aria-expanded]="open() === version.hash"
              [disabled]="busy()"
              [title]="formatDate(version.date) + ' · commit ' + version.hash.slice(0, 7)"
              (click)="toggle(version)"
            >
              <span class="titulo">{{ describe(version.message, versions()) }}</span>
              <span class="quando">
                Versão {{ versions().length - i }} · {{ formatDate(version.date) }}
                @if (first) {
                  <span class="selo">atual</span>
                }
              </span>
              @if (version.approval; as a) {
                <span class="quando" [class.vale]="first && approved()" data-testid="version-approval">Aprovada por {{ a.by }}, {{ formatDate(a.date) }}</span>
                @if (first && outdated()) {
                  <span class="quando" data-testid="version-outdated">Essa aprovação não vale mais: uma etapa anterior mudou</span>
                }
              }
            </button>
            @if (open() === version.hash) {
              <div class="aberta">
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
                @if (files(); as changed) {
                  <app-version-diff [files]="changed" />
                } @else {
                  <p class="caption">Lendo as mudanças…</p>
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
      position: relative;
      display: grid;
      grid-template-columns: 18px 1fr;
      gap: var(--space-1);
    }
    /* O fio vai de um marco ao seguinte e para antes de tocar neles. */
    li:not(:last-child)::before {
      position: absolute;
      top: 31px;
      bottom: -5px;
      left: 8px;
      width: 2px;
      border-radius: 1px;
      background: var(--selected);
      content: '';
    }
    .marco {
      display: grid;
      place-items: center;
      width: 18px;
      height: 18px;
      margin-top: 9px;
    }
    .marco::before {
      grid-area: 1 / 1;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      box-shadow: inset 0 0 0 1.5px var(--border-strong);
      content: '';
    }
    .marco.atual::before {
      background: var(--accent);
      box-shadow: none;
    }
    .marco.aprovada::before {
      width: 18px;
      height: 18px;
      background: transparent;
      box-shadow: inset 0 0 0 1.5px var(--border-strong);
    }
    .marco.aprovada.vale::before {
      background: var(--success);
      box-shadow: none;
    }
    .marco svg {
      z-index: 1;
      grid-area: 1 / 1;
      width: 11px;
      height: 11px;
      fill: none;
      stroke: var(--text-muted);
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 3;
    }
    .marco.vale svg {
      stroke: var(--surface);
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
    .titulo {
      overflow-wrap: anywhere;
    }
    .linha[aria-expanded='false'] .titulo {
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
    .quando {
      color: var(--text-muted);
      font: var(--font-caption);
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    .quando.vale {
      color: var(--text);
    }
    .selo {
      margin-left: var(--space-1);
      padding: 0 6px;
      border-radius: var(--radius-sm);
      background: var(--accent-subtle);
      color: var(--accent-ink);
      font: var(--font-caption);
    }
    .aberta {
      margin: var(--space-2) 0 var(--space-4);
      padding-left: 10px;
    }
    app-version-diff,
    .aberta > .caption:last-child {
      display: block;
      margin-top: var(--space-4);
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
  protected readonly describe = describeVersion;
  protected readonly icons = icons;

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
  /** O estado da etapa, ou null enquanto as aprovações são conferidas. */
  private readonly status = computed(() => {
    const project = this.ws.openProject();
    if (this.ws.verification() || project?.id !== this.projectId()) return null;
    return project.stages.find((s) => s.id === this.stage())?.status ?? null;
  });
  /** A aprovação da versão atual vale. Se uma etapa anterior mudou, a versão continua a mesma, mas ela não vale mais. */
  protected readonly approved = computed(() => this.status() === 'aprovada');
  protected readonly outdated = computed(() => this.status() === 'desatualizada');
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
