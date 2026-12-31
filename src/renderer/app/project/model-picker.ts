import { Component, computed, effect, ElementRef, HostListener, inject, input, output, signal, viewChild } from '@angular/core';
import type { ModelOption, ProviderId, ProviderStatus } from '../../../shared/contracts';
import { icons } from '../core/icons';
import { effortLabel, Models, type ModelChoice } from '../core/models';
import { providerIcons } from '../core/provider-icons';

const PROVIDER_IDS: readonly ProviderId[] = ['claude', 'codex', 'opencode'];
const PROVIDER_LABELS: Record<ProviderId, string> = { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode' };
/** Sem busca, a lista mostra isso e um "mostrar mais". O OpenCode tem centenas. */
const SHORT_LIST = 8;
/** Ctrl+1 a Ctrl+9 escolhem os primeiros da lista visível. */
const SHORTCUTS = 9;

export interface ModelPick extends ModelChoice {
  provider: ProviderId;
}

/**
 * Chip do composer com provedor, modelo e raciocínio num popover só, como o seletor do T3 Code:
 * provedores na coluna da esquerda, busca e modelos no meio, níveis de raciocínio à direita.
 */
@Component({
  selector: 'app-model-picker',
  template: `
    <button
      class="chip"
      data-testid="chat-provider"
      [attr.aria-label]="providerLabels[provider()] + ', ' + chipLabel() + (choice().effort ? ', ' + effortLabel(choice().effort!) : '')"
      [title]="providerLabels[provider()] + ' · modelo e raciocínio'"
      aria-haspopup="dialog"
      [attr.aria-expanded]="open()"
      (click)="toggle()"
    >
      <svg class="marca" viewBox="0 0 24 24" [style.color]="providerIcons[provider()].color">
        <path [attr.d]="providerIcons[provider()].path" [attr.fill-rule]="providerIcons[provider()].rule" />
      </svg>
      <span class="texto">{{ chipLabel() }}</span>
      @if (choice().effort; as effort) {
        <span class="nivel">{{ effortLabel(effort) }}</span>
      }
    </button>

    @if (open()) {
      <div class="pop" [class.abaixo]="below()" [style.left.px]="shift()" role="dialog" aria-label="Provedor, modelo e raciocínio" data-testid="model-picker" (keydown)="onKey($event)">
        <nav class="provs" aria-label="Provedor">
          @for (id of providerIds; track id) {
            <button
              class="prov"
              [class.atual]="id === viewing()"
              [class.apagado]="!!missing(id)"
              [attr.data-testid]="'chat-provider-' + id"
              [attr.aria-pressed]="id === provider()"
              [title]="providerLabels[id] + (missing(id) ? ' · ' + missing(id) : '')"
              (click)="pickProvider(id)"
            >
              <svg viewBox="0 0 24 24" [style.color]="providerIcons[id].color"><path [attr.d]="providerIcons[id].path" [attr.fill-rule]="providerIcons[id].rule" /></svg>
            </button>
          }
        </nav>

        <div class="modelos">
          <label class="busca">
            <svg viewBox="0 0 24 24"><path [attr.d]="icons.search" /></svg>
            <input
              #busca
              data-testid="model-search"
              placeholder="Buscar modelos…"
              [value]="query()"
              (input)="query.set($any($event.target).value); expanded.set(false)"
              (keydown.enter)="pickFirst()"
            />
          </label>
          <div class="lista" role="listbox" aria-label="Modelo">
            @if (!catalog()) {
              <p class="nada">Perguntando ao {{ providerLabels[viewing()] }}…</p>
            }
            @for (model of shown(); track model.id; let i = $index) {
              <button
                class="item"
                role="option"
                [attr.aria-selected]="isCurrent(model)"
                [attr.data-testid]="'model-' + (model.id ?? 'padrao')"
                [title]="model.description"
                (click)="pickModel(model)"
              >
                <svg class="marca" viewBox="0 0 24 24" [style.color]="providerIcons[viewing()].color">
                  <path [attr.d]="providerIcons[viewing()].path" [attr.fill-rule]="providerIcons[viewing()].rule" />
                </svg>
                <span class="nome">{{ model.label }}</span>
                @if (model.id === null) {
                  <span class="sub">{{ model.description }}</span>
                }
                @if (isCurrent(model)) {
                  <svg class="marcado" viewBox="0 0 24 24"><path [attr.d]="icons.check" /></svg>
                }
                <span class="espaco"></span>
                @if (i < shortcuts) {
                  <kbd>Ctrl+{{ i + 1 }}</kbd>
                }
              </button>
            } @empty {
              @if (catalog()) {
                <p class="nada">Nenhum modelo com "{{ query() }}".</p>
              }
            }
            @if (hidden() > 0) {
              <button class="mais" (click)="expanded.set(true)">Mostrar mais {{ hidden() }}</button>
            }
          </div>
          @if (catalog()?.error; as error) {
            <p class="aviso" [title]="error">Não deu para listar os modelos. Vale o padrão do CLI.</p>
          } @else if (missing(viewing()); as why) {
            <p class="aviso">{{ providerLabels[viewing()] }}: {{ why }}. Veja em Configurações.</p>
          }
        </div>

        <div class="niveis" role="listbox" aria-label="Raciocínio">
          <header>
            <span>Raciocínio</span>
            <span class="qual">{{ focusModel()?.id === null ? focusModel()?.description : focusModel()?.label }}</span>
          </header>
          @if (efforts().length) {
            <button class="nivel-item" role="option" [attr.aria-selected]="viewChoice().effort === null" data-testid="effort-padrao" (click)="pickEffort(null)">
              Padrão
              @if (viewChoice().effort === null) {
                <svg class="marcado" viewBox="0 0 24 24"><path [attr.d]="icons.check" /></svg>
              }
            </button>
            @for (effort of efforts(); track effort) {
              <button
                class="nivel-item"
                role="option"
                [attr.aria-selected]="viewChoice().effort === effort"
                [attr.data-testid]="'effort-' + effort"
                (click)="pickEffort(effort)"
              >
                {{ effortLabel(effort) }}
                @if (viewChoice().effort === effort) {
                  <svg class="marcado" viewBox="0 0 24 24"><path [attr.d]="icons.check" /></svg>
                }
              </button>
            }
          } @else {
            <p class="nada">{{ viewing() === 'opencode' ? 'O OpenCode não informa os níveis.' : 'Este modelo não tem níveis.' }}</p>
          }
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-flex;
      min-width: 0;
    }
    /* Um chip só, como no T3 Code: marca, modelo e o nível de raciocínio mais apagado. */
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      max-width: 280px;
      height: 28px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text);
      font: var(--font-ui);
      cursor: pointer;
      transition:
        background var(--motion-fast) var(--motion-easing),
        transform 60ms var(--motion-easing);
    }
    .chip:active {
      transform: scale(0.97);
    }
    .chip:hover,
    .chip[aria-expanded='true'] {
      background: var(--hover);
    }
    .texto {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .nivel {
      flex: none;
      color: var(--text-muted);
    }
    .marca {
      width: 14px;
      height: 14px;
      flex: none;
      fill: currentColor;
    }

    .pop {
      animation: surgir 140ms var(--motion-easing);
      position: absolute;
      bottom: calc(100% + 6px);
      left: 0;
      z-index: 20;
      display: grid;
      grid-template-columns: 44px minmax(0, 1fr) 168px;
      width: min(560px, calc(100vw - 48px));
      height: 340px;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--raised);
      box-shadow: var(--shadow-float);
      overflow: hidden;
    }
    /* Sem espaço acima (o composer no meio da conversa vazia, janela baixa), abre para baixo. */
    .pop.abaixo {
      top: calc(100% + 6px);
      bottom: auto;
    }

    .provs {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 6px 4px;
      border-right: 1px solid var(--hair);
    }
    .prov {
      position: relative;
      display: grid;
      place-items: center;
      height: 34px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--text-muted);
      cursor: pointer;
    }
    .prov svg {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }
    .prov:hover,
    .prov:focus-visible {
      background: var(--hover);
      outline: none;
    }
    .prov.atual {
      color: var(--text);
      background: var(--hover);
    }
    .prov.atual::after {
      content: '';
      position: absolute;
      right: -5px;
      top: 8px;
      bottom: 8px;
      width: 2px;
      border-radius: 2px;
      background: var(--accent);
    }
    .prov.apagado svg {
      opacity: 0.45;
    }

    .modelos {
      display: flex;
      flex-direction: column;
      min-width: 0;
      border-right: 1px solid var(--hair);
    }
    .busca {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      height: 38px;
      margin: 0 var(--space-3);
      border-bottom: 1px solid var(--hair);
      color: var(--text-subtle);
    }
    .busca:focus-within {
      border-bottom-color: var(--accent);
    }
    .busca svg {
      width: 14px;
      height: 14px;
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.6;
    }
    .busca input {
      flex: 1;
      min-width: 0;
      border: 0;
      background: transparent;
      outline: none;
      color: var(--text);
      font: 400 13px/18px var(--font-sans);
    }
    .lista {
      flex: 1;
      overflow-y: auto;
      padding: 6px;
    }
    .item {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      height: 32px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text);
      font: 500 13px/18px var(--font-sans);
      text-align: left;
      cursor: pointer;
    }
    .item:hover,
    .item:focus-visible {
      --text-subtle: var(--text-muted);
      background: var(--hover);
      outline: none;
    }
    .nome {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .sub {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    .espaco {
      flex: 1;
    }
    kbd {
      flex: none;
      padding: 1px 5px;
      border-radius: 4px;
      background: var(--hair);
      color: var(--text-subtle);
      font: 400 11px/14px var(--font-mono);
    }
    .marcado {
      width: 13px;
      height: 13px;
      flex: none;
      fill: none;
      stroke: var(--accent);
      stroke-width: 2;
    }
    .mais {
      height: 30px;
      padding: 0 var(--space-2);
      border: 0;
      background: transparent;
      color: var(--text-muted);
      font: 500 12px/16px var(--font-sans);
      cursor: pointer;
    }
    .mais:hover {
      color: var(--text);
    }
    .aviso {
      margin: 0;
      padding: 6px var(--space-3);
      border-top: 1px solid var(--hair);
      font: var(--font-caption);
      color: var(--text-subtle);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .niveis {
      display: flex;
      flex-direction: column;
      gap: 1px;
      padding: 0 6px 6px;
      overflow-y: auto;
    }
    .niveis header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      height: 38px;
      margin: 0 6px 6px;
      border-bottom: 1px solid var(--hair);
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    .qual {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .nivel-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 30px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text);
      font: 500 13px/18px var(--font-sans);
      text-align: left;
      cursor: pointer;
    }
    .nivel-item:hover,
    .nivel-item:focus-visible {
      background: var(--hover);
      outline: none;
    }
    .nada {
      margin: 0;
      padding: var(--space-2);
      font: var(--font-caption);
      color: var(--text-subtle);
    }
  `,
})
export class ModelPicker {
  readonly provider = input.required<ProviderId>();
  readonly providers = input<ProviderStatus[]>([]);
  readonly picked = output<ModelPick>();

  protected readonly icons = icons;
  protected readonly providerIcons = providerIcons;
  protected readonly providerIds = PROVIDER_IDS;
  protected readonly providerLabels = PROVIDER_LABELS;
  protected readonly shortcuts = SHORTCUTS;
  protected readonly effortLabel = effortLabel;
  private readonly models = inject(Models);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly busca = viewChild<ElementRef<HTMLInputElement>>('busca');

  protected readonly open = signal(false);
  protected readonly below = signal(false);
  /** O provedor aberto na coluna da esquerda. Escolher um modelo dele também escolhe ele. */
  protected readonly viewing = signal<ProviderId>('claude');
  protected readonly query = signal('');
  protected readonly expanded = signal(false);

  protected readonly choice = computed(() => this.models.choice(this.provider()));
  protected readonly viewChoice = computed(() => this.models.choice(this.viewing()));
  protected readonly catalog = computed(() => this.models.catalogs()[this.viewing()]);
  protected readonly chipLabel = computed(() => {
    const { model } = this.choice();
    // No padrão, o nome do modelo que o CLI escolhe (a descrição do "Padrão"), não o do provedor.
    if (model === null) return this.models.option(this.provider(), null)?.description || 'Padrão';
    return this.models.option(this.provider(), model)?.label ?? model;
  });

  private readonly filtered = computed<ModelOption[]>(() => {
    const all = this.catalog()?.models ?? [];
    const q = this.query().trim().toLowerCase();
    if (!q) return all;
    return all.filter((m) => `${m.label} ${m.id ?? ''} ${m.description}`.toLowerCase().includes(q));
  });
  protected readonly shown = computed(() =>
    this.expanded() || this.query().trim() ? this.filtered() : this.filtered().slice(0, SHORT_LIST),
  );
  protected readonly hidden = computed(() => this.filtered().length - this.shown().length);
  /** O modelo cujos níveis aparecem à direita: o escolhido no provedor aberto. */
  protected readonly focusModel = computed(() => this.catalog()?.models.find((m) => m.id === this.viewChoice().model));
  protected readonly efforts = computed(() => this.focusModel()?.efforts ?? []);

  constructor() {
    // O nome do modelo no chip vem da lista: pede a do provedor atual sem esperar abrir.
    effect(() => void this.models.load(this.provider()));
  }

  protected missing(id: ProviderId): string {
    const status = this.providers().find((p) => p.id === id);
    if (!status) return '';
    return !status.installed ? 'não instalado' : !status.loggedIn ? 'sem login' : '';
  }

  protected isCurrent(model: ModelOption): boolean {
    return this.viewing() === this.provider() && this.choice().model === model.id;
  }

  protected readonly shift = signal(0);

  protected toggle(): void {
    if (this.open()) return this.close();
    this.viewing.set(this.provider());
    this.reset();
    // 340px do popover, 6px de folga e a barra de título de 44px.
    const box = this.host.getBoundingClientRect();
    this.below.set(box.top < 340 + 6 + 44 + 8);
    // 560px de largura com 24px de folga: perto da borda direita, o popover recua para caber.
    const width = Math.min(560, innerWidth - 48);
    this.shift.set(Math.min(0, innerWidth - 24 - width - box.left));
    this.open.set(true);
    void this.models.load(this.provider());
    requestAnimationFrame(() => this.busca()?.nativeElement.focus());
  }

  /** Trocar de provedor já vale para a próxima mensagem, com o modelo que ele tinha. */
  protected pickProvider(id: ProviderId): void {
    this.viewing.set(id);
    this.reset();
    void this.models.load(id);
    if (id !== this.provider()) this.picked.emit({ provider: id, ...this.models.choice(id) });
    this.busca()?.nativeElement.focus();
  }

  /** O nível fica se o modelo novo aceita; senão volta ao padrão. */
  protected pickModel(model: ModelOption): void {
    const provider = this.viewing();
    const { effort } = this.models.choice(provider);
    this.choose(provider, { model: model.id, effort: effort && model.efforts.includes(effort) ? effort : null });
    this.close();
  }

  protected pickEffort(effort: string | null): void {
    const provider = this.viewing();
    this.choose(provider, { model: this.viewChoice().model, effort });
    this.close();
  }

  protected pickFirst(): void {
    const first = this.shown()[0];
    if (first) this.pickModel(first);
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.ctrlKey && /^[1-9]$/.test(event.key)) {
      const model = this.shown()[Number(event.key) - 1];
      if (model) {
        event.preventDefault();
        this.pickModel(model);
      }
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const options = [...this.host.querySelectorAll<HTMLElement>('.lista .item')];
    const at = options.indexOf(document.activeElement as HTMLElement);
    const next = event.key === 'ArrowDown' ? Math.min(at + 1, options.length - 1) : Math.max(at - 1, 0);
    options[next]?.focus();
  }

  private choose(provider: ProviderId, choice: ModelChoice): void {
    this.models.choose(provider, choice);
    this.picked.emit({ provider, ...choice });
  }

  private reset(): void {
    this.query.set('');
    this.expanded.set(false);
  }

  @HostListener('document:keydown.escape')
  protected close(): void {
    this.open.set(false);
  }

  @HostListener('document:pointerdown', ['$event'])
  protected outside(event: PointerEvent): void {
    if (this.open() && !(event.target instanceof Node && this.host.contains(event.target))) this.open.set(false);
  }
}
