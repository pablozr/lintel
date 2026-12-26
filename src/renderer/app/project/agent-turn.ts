import { Component, computed, DestroyRef, effect, type ElementRef, inject, input, signal, viewChild } from '@angular/core';
import type { ProviderId, ToolCall } from '../../../shared/contracts';
import { icons } from '../core/icons';
import { providerIcons } from '../core/provider-icons';
import { createMarkdownStream } from '../../../shared/markdown';
import { MarkdownView } from './markdown-view';

/** Em que pé a resposta está. `pronto` é uma mensagem gravada. */
export type TurnPhase = 'na-fila' | 'pensando' | 'ferramentas' | 'escrevendo' | 'pronto';

/** Verbo de cada ferramenta, no passado: a linha do tempo conta o que o provedor já fez. */
const TOOL_VERBS: Record<string, string> = {
  read: 'Leu',
  write: 'Criou',
  edit: 'Editou',
  multiedit: 'Editou',
  patch: 'Editou',
  apply_patch: 'Editou',
  notebookedit: 'Editou',
  delete: 'Apagou',
  grep: 'Buscou',
  glob: 'Listou',
  list: 'Listou',
  ls: 'Listou',
  bash: 'Rodou',
  shell: 'Rodou',
  skill: 'Carregou a skill',
  websearch: 'Pesquisou',
  webfetch: 'Abriu',
};

/**
 * Um turno do provedor: o raciocínio recolhível, a linha do tempo das ferramentas e o texto.
 * Serve ao stream (com cursor e cronômetro) e à mensagem gravada.
 */
@Component({
  selector: 'app-agent-turn',
  imports: [MarkdownView],
  template: `
    <span class="quem">
      @if (provider(); as id) {
        <svg [class.pulsa]="live()" viewBox="0 0 24 24" [style.color]="providerIcons[id].color">
          <path [attr.d]="providerIcons[id].path" [attr.fill-rule]="providerIcons[id].rule" />
        </svg>
      }
      <span class="modelo" data-testid="turn-model">{{ label() }}</span>
      @if (phaseLabel()) {
        <span class="fase" data-testid="turn-phase">· {{ phaseLabel() }}</span>
      }
    </span>

    @if (thinking() || phase() === 'pensando') {
      <div class="pensou" [class.aberto]="open()" data-testid="turn-thinking">
        <button class="cabeca" [attr.aria-expanded]="open()" (click)="toggle()">
          <span [class.brilho]="thinkingNow()">{{ thinkingNow() ? 'Pensando' : 'Pensou' }}</span>
          <span class="tempo mono">{{ seconds() }}</span>
          <svg class="seta" viewBox="0 0 24 24"><path [attr.d]="icons.chevronDown" /></svg>
        </button>
        @if (open()) {
          <div class="corpo" #corpo [class.vivo]="thinkingNow()">
            <p>{{ thinking() }}</p>
          </div>
        }
      </div>
    }

    @if (tools().length) {
      <ol class="linha" data-testid="turn-tools">
        @for (tool of tools(); track $index) {
          <li [class.falhou]="!tool.ok">
            <span class="ponto"></span>
            <span class="verbo">{{ verb(tool) }}</span>
            @if (tool.detail) {
              <span class="alvo mono" [title]="tool.detail">{{ tool.detail }}</span>
            }
            @if (!tool.ok) {
              <span class="nao">falhou</span>
            }
          </li>
        }
      </ol>
    }

    @if (text() || phase() === 'escrevendo') {
      <div class="texto" data-testid="turn-text">
        <app-markdown-view [blocks]="blocks()" [class.escrevendo]="phase() === 'escrevendo'" />
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }
    .quem {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    .quem svg {
      width: 14px;
      height: 14px;
      flex: none;
      fill: currentColor;
    }
    .modelo {
      color: var(--text-muted);
    }
    .fase {
      margin-left: -4px;
    }
    .pulsa {
      animation: pulsa 1.4s ease-in-out infinite;
    }
    @keyframes pulsa {
      50% {
        opacity: 0.35;
      }
    }

    .cabeca {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 24px;
      padding: 0 6px;
      margin-left: -6px;
      border: 0;
      border-radius: var(--radius-md);
      background: none;
      color: var(--text-muted);
      font: var(--font-ui);
      cursor: pointer;
      transition:
        background var(--motion-fast) var(--motion-easing),
        color var(--motion-fast) var(--motion-easing);
    }
    .cabeca:hover {
      --text-subtle: var(--text-muted);
      background: var(--hover);
      color: var(--text);
    }
    .tempo {
      font-size: 12px;
      color: var(--text-subtle);
    }
    .seta {
      width: 14px;
      height: 14px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
      stroke-linecap: round;
      stroke-linejoin: round;
      transform: rotate(-90deg);
      transition: transform var(--motion-base) var(--motion-easing);
    }
    .aberto .seta {
      transform: none;
    }
    /* O brilho corre pelas letras enquanto o modelo pensa: diz "vivo" sem spinner. */
    .brilho {
      background: linear-gradient(90deg, var(--text-subtle) 0%, var(--text-subtle) 40%, var(--text) 50%, var(--text-subtle) 60%, var(--text-subtle) 100%);
      background-size: 250% 100%;
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      animation: brilho 1.8s linear infinite;
    }
    @keyframes brilho {
      from {
        background-position: 100% 0;
      }
      to {
        background-position: 0 0;
      }
    }
    .corpo {
      margin: var(--space-1) 0 0 1px;
      padding: 2px 0 2px var(--space-3);
      border-left: 1px solid var(--border);
      max-height: 260px;
      overflow-y: auto;
    }
    .corpo.vivo {
      max-height: 132px;
      mask-image: linear-gradient(to bottom, transparent 0, #000 28px);
    }
    .corpo p {
      margin: 0;
      font: 400 13px/20px var(--font-sans);
      color: var(--text-muted);
      white-space: pre-wrap;
    }

    .linha {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
    }
    .linha li {
      position: relative;
      display: flex;
      align-items: baseline;
      gap: 6px;
      min-width: 0;
      padding: 3px 0 3px 18px;
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    /* O fio liga os pontos: a ordem é o que o provedor fez. */
    .linha li::before {
      content: '';
      position: absolute;
      left: 3px;
      top: 0;
      bottom: 0;
      width: 1px;
      background: var(--border);
    }
    .linha li:first-child::before {
      top: 11px;
    }
    .linha li:last-child::before {
      bottom: calc(100% - 11px);
    }
    .linha li:only-child::before {
      display: none;
    }
    .ponto {
      position: absolute;
      left: 0;
      top: 8px;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--canvas);
      border: 1px solid var(--border-strong);
    }
    .verbo {
      flex: none;
      color: var(--text-muted);
    }
    .alvo {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 12px;
    }
    .falhou .ponto {
      border-color: var(--danger);
    }
    .nao {
      flex: none;
      color: var(--danger);
    }

    .texto {
      --md-font: var(--font-body);
    }

    @media (prefers-reduced-motion: reduce) {
      .pulsa {
        animation: none;
      }
      .brilho {
        animation: none;
        background: none;
        color: var(--text-muted);
      }
    }
  `,
})
export class AgentTurn {
  readonly provider = input<ProviderId | null>(null);
  /** O nome do modelo que respondeu. */
  readonly label = input.required<string>();
  readonly phase = input<TurnPhase>('pronto');
  readonly thinking = input('');
  /** Tempo de raciocínio gravado. No stream, conta do `startedAt`. */
  readonly thinkingMs = input<number | null>(null);
  /** Quando o stream começou, para o cronômetro. */
  readonly startedAt = input<number | null>(null);
  /** Quando o raciocínio parou de chegar (a resposta ou uma ferramenta começou). */
  readonly thoughtUntil = input<number | null>(null);
  readonly tools = input<ToolCall[]>([]);
  readonly text = input('');
  private readonly parseStream = createMarkdownStream();
  protected readonly blocks = computed(() => this.parseStream(this.text()));

  protected readonly icons = icons;
  protected readonly providerIcons = providerIcons;
  protected readonly live = computed(() => this.phase() !== 'pronto');
  protected readonly thinkingNow = computed(() => this.phase() === 'pensando');
  /** null: segue o automático (aberto enquanto o raciocínio chega, fechado depois). */
  private readonly manual = signal<boolean | null>(null);
  protected readonly open = computed(() => this.manual() ?? (this.thinkingNow() && !!this.thinking()));
  private readonly now = signal(Date.now());
  private readonly corpo = viewChild<ElementRef<HTMLElement>>('corpo');

  protected readonly phaseLabel = computed(
    () =>
      // Pensando, quem diz é o bloco de raciocínio logo abaixo.
      ({ 'na-fila': 'na fila', pensando: '', ferramentas: 'trabalhando nos arquivos', escrevendo: 'escrevendo', pronto: '' })[
        this.phase()
      ],
  );

  protected readonly seconds = computed(() => {
    const saved = this.thinkingMs();
    const started = this.startedAt();
    const ms = saved ?? (started === null ? null : (this.thoughtUntil() ?? this.now()) - started);
    if (ms === null) return '';
    const s = Math.max(1, Math.round(ms / 1000));
    return s < 60 ? `${s}s` : `${Math.floor(s / 60)}min ${s % 60}s`;
  });

  constructor() {
    // O cronômetro só anda enquanto o modelo pensa.
    let timer: ReturnType<typeof setInterval> | null = null;
    effect(() => {
      if (this.thinkingNow() && !timer) timer = setInterval(() => this.now.set(Date.now()), 1000);
      else if (!this.thinkingNow() && timer) {
        clearInterval(timer);
        timer = null;
      }
    });
    inject(DestroyRef).onDestroy(() => timer && clearInterval(timer));

    // Pensando, o corpo acompanha o fim do texto, como um terminal.
    effect(() => {
      this.thinking();
      const el = this.corpo()?.nativeElement;
      if (el && this.thinkingNow()) requestAnimationFrame(() => (el.scrollTop = el.scrollHeight));
    });
  }

  protected toggle(): void {
    this.manual.set(!this.open());
  }

  protected verb(tool: ToolCall): string {
    return TOOL_VERBS[tool.name.toLowerCase()] ?? tool.name;
  }
}
