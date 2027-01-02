import { ChangeDetectorRef, Component, computed, effect, ElementRef, inject, input, linkedSignal, model, output, signal, untracked, viewChild } from '@angular/core';
import type { Diagram } from '../../../shared/diagram';
import { noPositions, type DiagramPositions } from '../../../shared/diagram-positions';
import { icons } from '../core/icons';
import {
  CARD_HEAD,
  CARD_OPEN,
  CARD_PAD,
  CARD_ROW,
  LABEL_LINE,
  createLayoutCache,
  pickLayout,
  NODE_LINE,
  NODE_TEXT_X,
  TILE,
  TILE_X,
  titleBox,
  type DiagramLayout,
  type PlacedNode,
  type FoldedDiagram,
} from './diagram-layout';
import { FOOTNOTE_LINE, footnoteBox } from './diagram-footnote';
import { applyPositions, isDrag, isFree, moveNode, nudgeNode } from './diagram-positions';
import { DIAGRAM_CSS } from './diagram-style';
import { flattenGroups, opensByViews, systemView } from './system-views';

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2.5;
/** Abaixo disso o texto de 13px fica menor que 11px: o quadro abre com rolagem em vez de encolher mais. */
const READABLE_ZOOM = 0.85;
const STEP = 1.2;
/** Folga lateral do desenho na área toda, igual ao padding do quadro. */
const FLOAT_SIDE = 16;
/** Acima disso o diagrama abre com os grupos recolhidos: primeiro a visão geral. */
const MANY_NODES = 16;
/** A folha da exportação: a mesma proporção de um slide. */
const SLIDE = { width: 1920, height: 1080 };
const FIXED_IN_VIEWS = 'Clique para abrir. Aqui não dá para mover: use “Tudo de uma vez”.';

const ARROWS: Record<string, { x: number; y: number; to: string }> = {
  ArrowLeft: { x: -1, y: 0, to: 'para a esquerda' },
  ArrowRight: { x: 1, y: 0, to: 'para a direita' },
  ArrowUp: { x: 0, y: -1, to: 'para cima' },
  ArrowDown: { x: 0, y: 1, to: 'para baixo' },
};

interface Drag {
  id: string;
  pointerId: number;
  /** Onde o ponteiro e a rolagem estavam ao apertar. */
  x: number;
  y: number;
  left: number;
  top: number;
  /** Quanto andou, em pixels da tela. */
  dx: number;
  dy: number;
  /** Passou do limiar: é arraste, não clique. */
  moving: boolean;
}

const KIND_LABEL = { client: 'cliente', service: 'serviço', db: 'banco de dados', queue: 'fila', external: 'serviço externo' } as const;

/** O diagrama desenhado: escolher e mover nós, aproximar (botões ou Ctrl+roda) e arrastar o fundo. */
@Component({
  selector: 'app-diagram-view',
  host: {
    '[class.ampliado]': 'expanded()',
    '[class.cheio]': 'full()',
    '[class.travado]': 'why()',
    '(document:keydown.escape)': 'escape($event)',
    '(keydown.escape)': 'escapeView($event)',
    '(document:focusin)': 'track($event)',
    '(document:pointerdown)': 'track($event)',
  },
  template: `
    <div class="topo">
    <div class="barra">
      @if (view(); as v) {
          <nav class="trilha caption" aria-label="Vistas do sistema">
            @if (v.path.length) {
              <button class="btn btn-ghost" data-testid="view-back" title="Voltar um nível (Esc)" (click)="up()">← Voltar</button>
            }
            <span data-testid="view-name">{{ above(v.crumbs) }}<strong>{{ v.crumbs.at(-1) }}</strong></span>
          </nav>
      }
      <!-- Uma linha só para tudo o que o desenho tem a dizer. -->
      <div class="avisos">
        <ng-content select="[aviso]" />
        @if (why()) {
          <p class="caption motivo" [class.fixo]="view()" [class.so-leitor]="notes() && !tried()" role="status" data-testid="diagram-blocked">{{ why() }}</p>
        }
        @if (notes() && !tried()) {
          <p class="caption notas" data-testid="view-notes">{{ notes() }}</p>
        }
      </div>
      <div class="grupo-barra">
      @if (grouped()) {
        <button class="btn btn-ghost" data-testid="view-all" [attr.aria-pressed]="all()" (click)="showAll(!all())">{{ all() ? 'Ver por grupos' : 'Tudo de uma vez' }}</button>
      }
      @if (!view() && drawing().groups.length > 1) {
        <button class="btn btn-ghost" data-testid="diagram-fold" (click)="foldAll(!closed().size)">{{ closed().size ? 'Abrir grupos' : 'Recolher grupos' }}</button>
      }
      @if (movable() && !why() && arranged()) {
        <button class="btn btn-ghost" data-testid="diagram-arrange" (click)="arrange()">Arrumar automaticamente</button>
      }
      <ng-content />
      </div>
      <div class="grupo-barra zoom">
      <button class="btn btn-ghost icone" title="Afastar (Ctrl+roda)" aria-label="Afastar" (click)="scale(1 / step)">
        <svg viewBox="0 0 24 24"><path [attr.d]="icons.minus" /></svg>
      </button>
      @if (full()) {
        <span class="num caption">{{ percent() }}</span>
      }
      <button class="btn btn-ghost icone" title="Aproximar (Ctrl+roda)" aria-label="Aproximar" data-testid="diagram-zoom-in" (click)="scale(step)">
        <svg viewBox="0 0 24 24"><path [attr.d]="icons.plus" /></svg>
      </button>
      <button
        class="btn btn-ghost icone"
        data-testid="diagram-expand"
        [title]="expanded() ? 'Voltar ao documento (Esc)' : 'Ampliar o diagrama'"
        [attr.aria-label]="expanded() ? 'Voltar ao documento' : 'Ampliar o diagrama'"
        (click)="expand(!expanded())"
      >
        <svg viewBox="0 0 24 24"><path [attr.d]="expanded() ? icons.x : icons.fit" /></svg>
      </button>
      </div>
    </div>
    <p class="so-leitor" role="status" data-testid="diagram-announce">{{ announce() }}</p>
    </div>
    <div
      class="quadro"
      #frame
      tabindex="-1"
      [class.arrastando]="panning() || drag()?.moving"
      (wheel)="wheel($event)"
      (pointerdown)="startPan($event)"
      (pointermove)="pointerMove($event)"
      (pointerup)="pointerUp($event)"
      (pointercancel)="cancelDrag(); panning.set(null)"
    >
      @if (layout(); as l) {
        <svg
          #svg
          xmlns="http://www.w3.org/2000/svg"
          data-testid="diagram"
          role="group"
          aria-label="Diagrama da arquitetura"
          [attr.viewBox]="'0 0 ' + l.width + ' ' + l.height"
          [attr.width]="l.width * zoom()"
          [attr.height]="l.height * zoom()"
        >
          @for (g of l.groups; track g.id) {
            <g class="grupo">
              <rect [attr.x]="g.x" [attr.y]="g.y" [attr.width]="g.width" [attr.height]="g.height" rx="14" />
              @if (!view()) {
                <g
                  class="recolher so-tela"
                  role="button"
                  tabindex="0"
                  [attr.aria-label]="'Recolher ' + g.label"
                  (click)="fold(g.id, true)"
                  (keydown.enter)="fold(g.id, true)"
                  (keydown.space)="fold(g.id, true); $event.preventDefault()"
                >
                  <title>Recolher</title>
                  <rect class="alvo" [attr.x]="g.x + g.width - 34" [attr.y]="g.y + 9" width="24" height="24" rx="6" />
                  <path [attr.d]="icons.minus" [attr.transform]="iconAt(g.x + g.width - 29, g.y + 14, 14)" />
                </g>
              }
            </g>
          }
          @for (e of l.edges; track $index) {
            <g class="seta" [class.ligada]="linked() === e.from || linked() === e.to" [class.apagada]="dimmed(e.from, e.to)">
              <path [attr.d]="e.path" />
              <path class="ponta" [attr.d]="e.arrow" />
            </g>
          }
          <!-- Depois de todas as setas: nenhuma passa por cima de um rótulo ou de um título. -->
          @for (e of l.edges; track $index) {
            @if (e.label.lines.length) {
              <g class="rotulo" [class.apagada]="dimmed(e.from, e.to)">
                <rect [attr.x]="e.label.x" [attr.y]="e.label.y" [attr.width]="e.label.width" [attr.height]="e.label.height" rx="9" />
                @for (line of e.label.lines; track $index; let i = $index) {
                  <text [attr.x]="e.label.x + e.label.width / 2" [attr.y]="e.label.y + 14.5 + i * labelLine">{{ line }}</text>
                }
              </g>
            }
          }
          @for (g of l.groups; track g.id) {
            @let t = titleBox(g);
            <g class="titulo">
              <rect [attr.x]="t.x" [attr.y]="t.y" [attr.width]="t.width" [attr.height]="t.height" />
              @for (line of g.lines; track $index; let i = $index) {
                <text [attr.x]="t.x + 5" [attr.y]="t.y + 14 + i * nodeLine">{{ line }}</text>
              }
            </g>
          }
          @for (n of l.nodes; track n.node.id) {
            <g
              [class]="'no ' + n.node.kind"
              role="button"
              tabindex="0"
              data-testid="diagram-node"
              [attr.data-node]="n.node.id"
              [attr.aria-label]="describe(n)"
              [attr.aria-pressed]="selected() === n.node.id"
              [class.cartao]="n.card"
              [class.chokepoint]="n.node.chokepoint && !n.card"
              [class.apagada]="far(n.node.id)"
              [class.escolhido]="selected() === n.node.id"
              [class.movel]="draggable(n)"
              [class.contexto]="n.context"
              [attr.transform]="dragged(n.node.id)"
              [attr.aria-keyshortcuts]="draggable(n) ? 'Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight' : null"
              (pointerdown)="startDrag($event, n)"
              (keydown)="arrows($event, n)"
              (click)="click(n)"
              (keydown.enter)="choose(n)"
              (keydown.space)="choose(n); $event.preventDefault()"
            >
              <rect class="caixa" [attr.x]="n.x" [attr.y]="n.y" [attr.width]="n.width" [attr.height]="n.height" [attr.rx]="n.card ? 12 : 10" />
              @if (n.card; as card) {
                @let head = n.y + cardHead + (n.lines.length - 1) * nodeLine;
                @let right = n.x + n.width - cardPad;
                @for (line of n.lines; track $index; let i = $index) {
                  <text class="nome" [attr.x]="n.x + cardPad" [attr.y]="n.y + 27 + i * nodeLine">{{ line }}</text>
                }
                <text class="conta recuada" [attr.x]="right - cardOpen" [attr.y]="n.y + 27">{{ n.inside }}</text>
                @if (opens(n)) {
                  <path class="abre so-tela" [attr.d]="icons.chevronDown" [attr.transform]="iconAt(right - 11, n.y + 16, 14) + ' rotate(-90 12 12)'" />
                }
                <path class="risca" [attr.d]="'M' + n.x + ' ' + head + 'h' + n.width" />
                @for (item of card.items; track $index; let i = $index) {
                  @let y = head + 12 + i * cardRow;
                  <g [class]="'item ' + item.kind">
                    <path class="simbolo" [attr.d]="icons[item.kind]" [attr.transform]="iconAt(n.x + cardPad, y, 14)" />
                    <text [attr.x]="n.x + 38" [attr.y]="y + 11.5">{{ item.label }}</text>
                    @if (item.count) {
                      <text class="conta" [attr.x]="right" [attr.y]="y + 11.5">{{ item.count }}</text>
                    }
                    @if (item.chokepoint) {
                      <path class="aviso" [attr.d]="icons.alert" [attr.transform]="iconAt(right - 13 - (item.count ? 22 : 0), y, 13)" />
                    }
                  </g>
                }
                @if (card.more) {
                  @let y = head + 12 + card.items.length * cardRow;
                  <text class="mais" [attr.x]="n.x + 38" [attr.y]="y + 11.5">e mais {{ card.more }}</text>
                  @if (card.alert) {
                    <path class="aviso" [attr.d]="icons.alert" [attr.transform]="iconAt(right - 13, y, 13)" />
                  }
                }
              } @else {
                @let middle = n.y + n.height / 2;
                @let top = middle + 4.5 - ((n.lines.length + (n.detail ? 1 : 0) - 1) / 2) * nodeLine;
                <rect class="ladrilho" [attr.x]="n.x + tileX" [attr.y]="middle - tile / 2" [attr.width]="tile" [attr.height]="tile" rx="7" />
                <path class="simbolo" [attr.d]="n.inside ? icons.folder : icons[n.node.kind]" [attr.transform]="iconAt(n.x + tileX + 6, middle - 8, 16)" />
                @for (line of n.lines; track $index; let i = $index) {
                  <text class="nome" [attr.x]="n.x + textX" [attr.y]="top + i * nodeLine">{{ line }}</text>
                }
                @if (n.detail) {
                  <text class="detalhe" [attr.x]="n.x + textX" [attr.y]="top + n.lines.length * nodeLine">{{ n.detail }}</text>
                }
                @if (n.node.chokepoint) {
                  <path class="aviso" [attr.d]="icons.alert" [attr.transform]="iconAt(n.x + n.width - 24, middle - 7, 14)" />
                }
              }
            </g>
          }
          @if (ghost(); as g) {
            <!-- Por cima de tudo: a caixa arrastada passaria por baixo das desenhadas depois dela. -->
            <rect class="sombra" [class.sem-lugar]="g.invalid" [attr.x]="g.x" [attr.y]="g.y" [attr.width]="g.width" [attr.height]="g.height" rx="10" />
          }
        </svg>
      } @else if (failed()) {
        <p class="caption falhou">Não foi possível desenhar o diagrama: {{ failed() }}</p>
      }
    </div>
  `,
  styles: [
    DIAGRAM_CSS,
    `
    :host {
      display: block;
    }
    .grupo-barra {
      display: contents;
    }
    .avisos {
      display: flex;
      flex: 1 1 0;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1) var(--space-3);
      min-width: 0;
    }
    .avisos:empty {
      display: none;
    }
    .num {
      min-width: 44px;
      text-align: center;
      color: var(--text-muted);
      font-variant-numeric: tabular-nums;
    }
    :host(.cheio) {
      position: relative;
      display: flex;
      flex-direction: column;
      height: 100%;
      /* Com o app muito ampliado, os controles sozinhos passam da área: rola em vez de cortar (WCAG 1.4.4 e 1.4.10). */
      overflow: auto;
    }
    :host(.cheio) .quadro {
      flex: 1;
      margin-bottom: var(--space-2);
      /* O desenho não some quando os controles tomam a altura toda. */
      min-height: 160px;
      max-height: none;
      padding: 0 16px;
      border: 0;
      border-radius: 0;
    }
    /* No fluxo, e não por cima: o quadro fica com o que sobra, e o desenho que rola não passa por baixo deles. */
    :host(.cheio) .topo {
      position: relative;
      z-index: 1;
      flex: none;
      margin: var(--space-3) var(--space-4) var(--space-2);
    }
    :host(.cheio) .barra {
      gap: var(--space-1) 2px;
      margin: 0;
    }
    .grupo-barra:not(:empty) + .zoom {
      margin-left: var(--space-1);
      padding-left: var(--space-2);
      border-left: 1px solid var(--border);
    }
    :host(.cheio) .grupo-barra {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px;
    }
    :host(.cheio) .grupo-barra:empty {
      display: none;
    }
    /* A trilha e os botões em cima; os avisos, sempre na linha de baixo. */
    :host(.cheio) .trilha {
      margin-right: auto;
    }
    :host(.cheio) .trilha > span:first-child {
      padding-left: var(--space-2);
    }
    :host(.cheio) .avisos {
      order: 1;
      flex-basis: 100%;
      column-gap: var(--space-1);
    }
    .quadro {
      display: flex;
      min-height: 240px;
      max-height: min(62vh, 640px);
      overflow: auto;
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--surface);
      cursor: grab;
      touch-action: none;
    }
    .quadro.arrastando {
      cursor: grabbing;
      user-select: none;
    }
    .quadro > svg {
      /* Com movimento reduzido, a duração global de 1ms faria o tamanho mudar um quadro depois, e o foco rolaria pela medida velha. */
      transition-property: none;
      flex: none;
      margin: auto;
      font-family: var(--font-sans);
    }
    /* O mesmo para a posição das peças: com uma delas no lugar velho, a caixa mede mais que o quadro, e a rolagem mira o topo errado. */
    :where(.quadro > svg *) {
      transition-property: none;
    }
    .no {
      cursor: pointer;
      outline: 0;
    }
    .no .caixa {
      /* A de um serviço externo não tem preenchimento, e o clique no vão dela também vale. */
      pointer-events: all;
      transition: stroke var(--motion-fast) var(--motion-easing);
    }
    .no:hover .caixa {
      stroke: var(--text-subtle);
    }
    .no.chokepoint:hover .caixa {
      stroke: var(--warning);
    }
    /* O .quadro faz o foco e a escolha vencerem as bordas de ponto crítico, de vizinho e de ponteiro. */
    .quadro .no:focus-visible .caixa,
    .quadro .no.escolhido .caixa {
      stroke: var(--accent);
      stroke-width: 2;
    }
    .no .abre {
      fill: none;
      stroke: var(--text-subtle);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .no:hover .abre {
      stroke: var(--text);
    }
    .no.movel {
      cursor: grab;
      user-select: none;
    }
    .arrastando .no {
      cursor: grabbing;
    }
    .sombra {
      fill: none;
      stroke: var(--accent);
      stroke-width: 2;
      pointer-events: none;
    }
    .sombra.sem-lugar {
      stroke: var(--warning);
      stroke-dasharray: 5 4;
    }
    .motivo,
    .notas {
      margin: 0;
      padding: 0 var(--space-2);
      color: var(--warning);
    }
    .motivo.fixo,
    .notas {
      color: var(--text-muted);
    }
    .trilha {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 28px;
      margin-right: var(--space-3);
    }
    .trilha strong {
      font-weight: 600;
      color: var(--text);
    }
    .so-leitor {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: 0;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .recolher {
      cursor: pointer;
      outline: 0;
      opacity: 0;
      transition: opacity var(--motion-fast) var(--motion-easing);
    }
    .grupo:hover .recolher,
    .recolher:focus-visible {
      opacity: 1;
    }
    .recolher .alvo {
      fill: var(--surface);
      stroke: var(--border);
    }
    .recolher:focus-visible .alvo {
      stroke: var(--accent);
    }
    .recolher path {
      fill: none;
      stroke: var(--text-muted);
      stroke-width: 2;
      stroke-linecap: round;
    }
    .seta.ligada path {
      stroke: var(--text-muted);
      stroke-width: 1.75;
    }
    .seta.ligada .ponta {
      fill: var(--text-muted);
    }
    .no,
    .seta,
    .rotulo {
      transition: opacity var(--motion-fast) var(--motion-easing);
    }
    .no.apagada {
      opacity: 0.4;
    }
    .seta.apagada,
    .rotulo.apagada {
      opacity: 0.25;
    }
    .falhou {
      padding: var(--space-4);
    }
    .barra {
      display: flex;
      flex-wrap: wrap;
      /* Sem o "safe", o botão mais largo que a área transborda para a esquerda, onde não dá para rolar. */
      justify-content: safe flex-end;
      align-items: center;
      gap: 2px;
      min-height: 28px;
      margin-bottom: var(--space-1);
    }
    :host(.ampliado) {
      position: fixed;
      inset: 40px var(--detalhes, 0) 0 0;
      z-index: 20;
      display: flex;
      flex-direction: column;
      padding: var(--space-2) var(--space-4) var(--space-4);
      background: var(--canvas);
    }
    :host(.ampliado.cheio) {
      height: auto;
      padding: 0;
      background: var(--surface);
    }
    :host(.ampliado) .quadro {
      flex: 1;
      max-height: none;
    }
  `,
  ],
})
export class DiagramView {
  readonly diagram = input.required<Diagram>();
  /** O nó escolhido, ou null. */
  readonly selected = model<string | null>(null);

  /** Desenha tudo, sem recolher os grupos de um diagrama grande. */
  readonly whole = input(false);
  /** O desenho ficou pronto: vazio, ou o motivo de não ter dado. */
  readonly drawn = output<string>();
  /** Onde a pessoa pôs as caixas. */
  readonly positions = input<DiagramPositions>(noPositions());
  /** Dá para arrastar as caixas. */
  readonly movable = input(false);
  /** Por que não dá para mover agora. */
  readonly blocked = input('');
  /** O quadro ocupa a altura que houver, com os controles acima e abaixo dele. */
  readonly full = input(false);
  /** A pessoa moveu uma caixa (ou voltou ao automático). */
  readonly moved = output<DiagramPositions>();
  /** Um sistema grande abre por vistas: a Geral e o detalhe de cada grupo (ADR-0048). */
  readonly views = input(false);

  private readonly path = signal<readonly string[]>([]);
  protected readonly all = signal(false);
  protected readonly grouped = computed(() => this.views() && opensByViews(this.diagram()));
  private readonly view = computed(() => (this.grouped() && !this.all() ? systemView(this.diagram(), this.path()) : null));
  /** O nome da vista na tela; vazio quando é o diagrama inteiro. */
  readonly viewName = computed(() => this.view()?.name ?? '');
  /** O que se desenha: a vista, ou o diagrama com um nível de grupo. */
  private readonly drawing = computed<FoldedDiagram>(() => this.view()?.diagram ?? flattenGroups(this.diagram()));
  private readonly placed = computed(() => (this.view() ? noPositions() : this.positions()));
  /** O que o nível avisa: as divisões, os vizinhos e quem está em "mais N". */
  protected readonly notes = computed(() => this.view()?.notes.join(' ') ?? '');
  /** Tentou arrastar uma caixa numa vista: a explicação toma o lugar dos avisos. */
  protected readonly tried = signal(false);
  private held: { x: number; y: number } | null = null;
  protected readonly why = computed(() => (this.view() && this.movable() ? FIXED_IN_VIEWS : this.blocked()));
  /** Quem recebe o foco quando a vista nova ficar pronta: a que estava focada deixou de existir. */
  private refocus = '';
  /** O último foco ou clique foi no diagrama ou nos controles dele, mesmo que o alvo já tenha sumido. */
  private within = false;
  /** De onde a vista nova nasce, em pixels da janela; null só troca com um esmaecer. */
  private from: { x: number; y: number } | null | undefined;
  /** O nível na tela, para saber quando o arquivo o trocou. */
  private shown: string | null = null;
  /** O arquivo mudou: o foco pode ter caído junto com a caixa ou a vista antiga. */
  private lost = false;

  protected readonly icons = icons;
  protected readonly step = STEP;
  protected readonly tile = TILE;
  protected readonly tileX = TILE_X;
  protected readonly textX = NODE_TEXT_X;
  protected readonly nodeLine = NODE_LINE;
  protected readonly labelLine = LABEL_LINE;
  protected readonly cardHead = CARD_HEAD;
  protected readonly cardOpen = CARD_OPEN;
  protected readonly cardPad = CARD_PAD;
  protected readonly cardRow = CARD_ROW;
  protected readonly titleBox = titleBox;

  /** Os grupos recolhidos. */
  protected readonly closed = signal<ReadonlySet<string>>(new Set());
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly getLayouts = createLayoutCache();
  private layouts: DiagramLayout[] = [];
  /** A nota da vista que está desenhada; a de uma vista nova só vale quando o layout dela chega. */
  private footnote = '';
  /** A pessoa aproximou ou afastou: mudar a largura do painel não mexe mais no zoom. */
  private zoomed = false;
  /** O layout do elk na direção que está na tela. */
  private readonly base = signal<DiagramLayout | null>(null);
  private readonly placement = computed(() => {
    const base = this.base();
    return base ? applyPositions(base, this.placed()[base.direction]) : null;
  });
  protected readonly layout = computed(() => this.placement()?.layout ?? null);
  protected readonly arranged = computed(() => Object.values(this.placed()).some((p) => Object.keys(p).length > 0));
  protected readonly drag = signal<Drag | null>(null);
  protected readonly announce = signal('');
  /** O clique que o navegador manda depois de um arraste não escolhe o nó. */
  private swallowClick = false;
  /** O contorno da caixa onde ela cairia, e se ali cabe. */
  protected readonly ghost = computed(() => {
    const drag = this.drag();
    const layout = this.layout();
    const node = layout?.nodes.find((n) => n.node.id === drag?.id);
    if (!drag?.moving || !layout || !node) return null;
    const at = this.dropPoint(node, drag);
    return { ...at, width: node.width, height: node.height, invalid: !isFree(layout, drag.id, at) };
  });
  protected readonly failed = signal('');
  protected readonly zoom = signal(1);
  protected readonly percent = computed(() => `${Math.round(this.zoom() * 100)}%`);
  protected readonly expanded = linkedSignal({ source: this.full, computation: () => false });
  protected readonly panning = signal<{ x: number; y: number; left: number; top: number } | null>(null);
  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly svg = viewChild<ElementRef<SVGSVGElement>>('svg');
  protected readonly linked = computed(() => {
    const id = this.selected();
    return id !== null && this.layout()?.nodes.some((n) => n.node.id === id) ? id : null;
  });

  constructor() {
    effect(() => {
      this.diagram();
      untracked(() => this.follow());
    });
    effect(() => {
      const { nodes, groups } = this.drawing();
      this.closed.set(new Set(!this.whole() && nodes.length > MANY_NODES && groups.length > 1 ? groups.map((g) => g.id) : []));
    });
    effect((onCleanup) => {
      const frame = this.frame().nativeElement;
      const observer = new ResizeObserver(() => {
        // Escondido no meio de um arraste, o soltar não vale mais.
        if (!frame.offsetWidth) return this.cancelDrag();
        // Um desenho que chegou com o quadro escondido ainda não foi posto na tela, com zoom à mão ou sem.
        if (!this.zoomed || !this.layouts.includes(this.base()!)) this.fit();
        else this.keepInView();
      });
      // Só o quadro: na área toda, os controles que ganham uma linha já o encolhem pelo CSS.
      observer.observe(frame);
      onCleanup(() => observer.disconnect());
    });
    effect((onCleanup) => {
      const pending = this.getLayouts(this.drawing(), this.closed());
      const footnote = this.view()?.footnote ?? '';
      let stale = false;
      onCleanup(() => (stale = true));
      pending.then(
        (layouts) => {
          if (stale) return;
          this.failed.set('');
          this.layouts = layouts;
          this.footnote = footnote;
          untracked(() => this.fit());
          this.appear();
          this.drawn.emit('');
          if (this.lost) {
            this.lost = false;
            this.cdr.detectChanges();
            // Só quem ficou sem foco: quem está digitando em outro lugar não sai de lá.
            if (this.within && document.activeElement === document.body) this.frame().nativeElement.focus();
          }
          if (this.refocus) {
            this.cdr.detectChanges();
            this.host.nativeElement.querySelector<HTMLElement | SVGElement>(this.refocus)?.focus();
            this.refocus = '';
          }
        },
        (error: unknown) => {
          if (stale) return;
          this.layouts = [];
          this.base.set(null);
          this.failed.set(error instanceof Error ? error.message : String(error));
          this.drawn.emit(this.failed());
        },
      );
    });
  }

  /** Uma cópia do desenho na direção que enche melhor um slide, com os grupos como estão na tela. */
  slide(): SVGSVGElement | null {
    const shown = this.base();
    if (!shown) return null;
    // Troca, copia e volta na mesma tarefa: o navegador não chega a pintar.
    this.base.set(pickLayout(this.arrangedLayouts(), SLIDE));
    this.cdr.detectChanges();
    const copy = this.svg()?.nativeElement.cloneNode(true) as SVGSVGElement | undefined;
    this.base.set(shown);
    this.cdr.detectChanges();
    // A seta do cartão é só da tela: no papel, a contagem volta para a margem.
    copy?.querySelectorAll('.recuada').forEach((t) => t.setAttribute('x', String(Number(t.getAttribute('x')) + CARD_OPEN)));
    if (copy && this.footnote) addFootnote(copy, this.footnote);
    return copy ?? null;
  }

  protected track(event: Event): void {
    this.within = this.host.nativeElement.contains(event.target as Node);
  }

  private level(): string {
    const view = this.view();
    return view ? `v:${view.path.join('/')}` : 'all';
  }

  /** O grupo aberto pode sumir do arquivo, ou o sistema encolher, com a vista na tela. */
  private follow(): void {
    const level = this.level();
    // A caixa focada pode sumir sem a vista mudar.
    if (this.shown !== null && (level !== this.shown || this.host.nativeElement.contains(document.activeElement))) this.lost = true;
    if (this.shown !== null && level !== this.shown) {
      this.path.set(this.view()?.path ?? []);
      this.announceLevel();
    }
    this.shown = level;
  }

  private announceLevel(): void {
    this.announce.set(this.view() ? `Vista ${this.viewName()}.` : 'Diagrama inteiro.');
  }

  protected fold(id: string, close: boolean): void {
    const closed = new Set(this.closed());
    if (close) closed.add(id);
    else closed.delete(id);
    this.setClosed(closed);
  }

  protected showAll(all: boolean): void {
    this.all.set(all);
    this.entered();
  }

  protected up(): void {
    const path = this.view()?.path;
    if (!path?.length) return;
    this.refocus = `[data-node="${path.at(-1)}"]`;
    this.path.set(path.slice(0, -1));
    this.entered();
  }

  /** A vista aberta cresce da caixa clicada; as outras trocas só esmaecem. */
  private appear(): void {
    const from = this.from;
    if (from === undefined) return;
    this.from = undefined;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.cdr.detectChanges();
    const svg = this.svg()?.nativeElement;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const style = getComputedStyle(svg);
    svg.animate(
      from
        ? [{ opacity: 0, transform: 'scale(0.94)', transformOrigin: `${from.x - box.left}px ${from.y - box.top}px` }, { opacity: 1, transform: 'none', transformOrigin: `${from.x - box.left}px ${from.y - box.top}px` }]
        : [{ opacity: 0 }, { opacity: 1 }],
      { duration: parseFloat(style.getPropertyValue('--motion-base')), easing: style.getPropertyValue('--motion-easing') },
    );
  }

  /** O escolhido continua se a caixa dele está na vista nova. */
  private entered(from: { x: number; y: number } | null = null): void {
    this.zoomed = false;
    this.tried.set(false);
    this.from = from;
    if (!this.drawing().nodes.some((n) => n.id === this.selected())) this.selected.set(null);
    this.shown = this.level();
    this.announceLevel();
  }

  protected escapeView(event: Event): void {
    // Arraste e tela ampliada saem primeiro, pelo Esc do documento.
    if (this.drag() || this.expanded()) return;
    if (this.view()?.path.length) {
      event.stopPropagation();
      this.up();
    } else if (this.linked() !== null) {
      event.stopPropagation();
      this.selected.set(null);
    }
  }

  /** Devolve o foco à caixa; se ela não está à vista, ao quadro. */
  focusNode(id: string): void {
    (this.host.nativeElement.querySelector<SVGElement>(`[data-node="${id}"]`) ?? this.frame().nativeElement).focus();
  }

  protected foldAll(close: boolean): void {
    this.setClosed(new Set(close ? this.drawing().groups.map((g) => g.id) : []));
  }

  private setClosed(closed: ReadonlySet<string>): void {
    const chosen = this.drawing().nodes.find((n) => n.id === this.selected());
    if (chosen?.group && closed.has(chosen.group)) this.selected.set(null);
    this.zoomed = false;
    this.closed.set(closed);
  }

  protected choose(placed: PlacedNode): void {
    const id = placed.node.id;
    const view = this.view();
    const target = view?.targets.get(id);
    if (target) {
      this.refocus = '[data-testid="view-back"]';
      const box = this.host.nativeElement.querySelector(`[data-node="${id}"]`)!.getBoundingClientRect();
      this.path.set(target);
      return this.entered({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    }
    // "mais N" não abre nada: os nomes já estão escritos acima do quadro.
    if (placed.inside) return view ? undefined : this.fold(id, false);
    this.selected.set(this.selected() === id ? null : id);
  }

  protected dimmed(from: string, to: string): boolean {
    const id = this.linked();
    return id !== null && from !== id && to !== id;
  }

  /** Com um nó escolhido, o que não se liga a ele recua. */
  protected far(id: string): boolean {
    const chosen = this.linked();
    if (chosen === null || chosen === id) return false;
    return !this.layout()?.edges.some((e) => (e.from === chosen && e.to === id) || (e.to === chosen && e.from === id));
  }

  protected describe({ node, inside, detail, context }: PlacedNode): string {
    const around = context ? ', vizinho de fora' : '';
    if (inside && this.view()) return `${node.label}, ${detail ?? `${inside} itens`}${node.chokepoint ? ', com chokepoint' : ''}${around}${this.view()!.targets.has(node.id) ? ', abre o grupo' : ''}`;
    if (inside) return `${node.label}, grupo recolhido, ${inside} itens${node.chokepoint ? ', com chokepoint' : ''}`;
    return `${node.label}, ${KIND_LABEL[node.kind]}${node.chokepoint ? ', chokepoint' : ''}${around}`;
  }

  /** Os níveis acima do que está na tela, já com o separador. */
  protected above(crumbs: readonly string[]): string {
    return crumbs.slice(0, -1).map((c) => `${c} › `).join('');
  }

  /** Um clique no cartão leva a algum lugar: a seta dele só aparece assim. */
  protected opens(node: PlacedNode): boolean {
    return this.view()?.targets.has(node.node.id) ?? true;
  }

  protected iconAt(x: number, y: number, size: number): string {
    return `translate(${x} ${y}) scale(${size / 24})`;
  }

  protected expand(on: boolean): void {
    this.expanded.set(on);
    this.zoomed = false;
    requestAnimationFrame(() => this.fit());
  }

  /** Escolhe a direção e o zoom para o espaço: do menor tamanho legível ao natural (ampliado, até 1,5×). */
  protected fit(): void {
    const frame = this.frame().nativeElement;
    // Sem contar a barra de rolagem, que some quando o desenho cabe.
    if (!this.layouts.length || frame.offsetWidth <= 2) return;
    const full = this.full();
    const width = frame.offsetWidth - 2 - (full ? 2 * FLOAT_SIDE : 0);
    // No documento, a altura vai até o limite do CSS; ampliado ou na área toda, é a do quadro.
    const height = full || this.expanded() ? frame.offsetHeight - 2 : Math.min(innerHeight * 0.62, 640);
    const base = pickLayout(this.arrangedLayouts(), { width, height });
    const { layout } = applyPositions(base, this.placed()[base.direction]);
    const fits = Math.min(width / layout.width, height / layout.height, this.expanded() ? 1.5 : 1);
    this.base.set(base);
    this.zoom.set(Math.max(READABLE_ZOOM, fits));
    this.keepInView();
  }

  /** Os detalhes estreitam o quadro: o item escolhido não pode sair da vista. */
  private keepInView(): void {
    if (this.full()) requestAnimationFrame(() => this.host.nativeElement.querySelector(`[data-node="${this.selected()}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }

  /**
   * As direções em que a pessoa já arrumou caixas; sem nenhuma, todas. Trocar de direção porque o
   * quadro ou o diagrama mudou faria o arranjo dela sumir da tela.
   */
  private arrangedLayouts(): DiagramLayout[] {
    const positions = this.placed();
    const arranged = this.layouts.filter((l) => l.nodes.some((n) => Object.hasOwn(positions[l.direction], n.node.id)));
    return arranged.length ? arranged : this.layouts;
  }

  protected scale(factor: number, at?: { x: number; y: number }): void {
    const frame = this.frame().nativeElement;
    const from = this.zoom();
    const to = clamp(from * factor);
    if (to === from) return;
    this.zoomed = true;
    // O ponto sob o cursor (ou o meio do quadro) fica parado.
    const x = at?.x ?? frame.clientWidth / 2;
    const y = at?.y ?? frame.clientHeight / 2;
    const left = ((frame.scrollLeft + x) * to) / from - x;
    const top = ((frame.scrollTop + y) * to) / from - y;
    this.zoom.set(to);
    requestAnimationFrame(() => frame.scrollTo(left, top));
  }

  protected wheel(event: WheelEvent): void {
    if (!event.ctrlKey) return;
    event.preventDefault();
    const box = this.frame().nativeElement.getBoundingClientRect();
    this.scale(event.deltaY < 0 ? STEP : 1 / STEP, { x: event.clientX - box.left, y: event.clientY - box.top });
  }

  protected draggable(node: PlacedNode): boolean {
    return this.movable() && !this.why() && !node.inside;
  }

  protected click(node: PlacedNode): void {
    if (this.swallowClick) this.swallowClick = false;
    else this.choose(node);
  }

  protected dragged(id: string): string | null {
    const drag = this.drag();
    if (!drag?.moving || drag.id !== id) return null;
    return `translate(${drag.dx / this.zoom()} ${drag.dy / this.zoom()})`;
  }

  protected startDrag(event: PointerEvent, node: PlacedNode): void {
    this.swallowClick = false;
    this.held = this.view() && this.movable() && event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
    if (event.button !== 0 || !this.draggable(node)) return;
    const { scrollLeft: left, scrollTop: top } = this.frame().nativeElement;
    const { pointerId, clientX: x, clientY: y } = event;
    this.drag.set({ id: node.node.id, pointerId, x, y, left, top, dx: 0, dy: 0, moving: false });
  }

  protected pointerMove(event: PointerEvent): void {
    const { drag, held } = { drag: this.drag(), held: this.held };
    if (held && event.buttons & 1 && isDrag(event.clientX - held.x, event.clientY - held.y)) {
      this.held = null;
      this.tried.set(true);
      // Quem quis mover não pediu para abrir o grupo ao soltar.
      this.swallowClick = true;
    }
    if (!drag) return this.pan(event);
    // O botão foi solto fora do quadro antes de o arraste começar.
    if (event.type === 'pointermove' && !(event.buttons & 1)) return this.cancelDrag();
    const frame = this.frame().nativeElement;
    const dx = event.clientX - drag.x + frame.scrollLeft - drag.left;
    const dy = event.clientY - drag.y + frame.scrollTop - drag.top;
    const moving = drag.moving || isDrag(dx, dy);
    if (moving && !drag.moving) frame.setPointerCapture(drag.pointerId);
    this.drag.set({ ...drag, dx, dy, moving });
  }

  protected pointerUp(event: PointerEvent): void {
    this.held = null;
    this.panning.set(null);
    if (!this.drag()) return;
    this.pointerMove(event);
    const drag = this.drag();
    this.drag.set(null);
    if (!drag?.moving) return;
    this.swallowClick = true;
    const base = this.base();
    const node = this.layout()?.nodes.find((n) => n.node.id === drag.id);
    if (!base || !node || this.why()) return;
    const next = moveNode(base, this.positions()[base.direction], drag.id, this.dropPoint(node, drag));
    if (next) this.keep(base, next, `${node.node.label} mudou de lugar.`, node.node.id);
    else this.announce.set('Não cabe ali: a caixa voltou.');
  }

  protected cancelDrag(): void {
    this.held = null;
    if (this.drag()?.moving) this.swallowClick = true;
    this.drag.set(null);
  }

  protected escape(event: Event): void {
    // Escondido (o painel o cobre, ou outra vista está aberta), nenhum Esc é daqui.
    if (!this.frame().nativeElement.checkVisibility({ visibilityProperty: true })) return;
    if (this.drag()) this.cancelDrag();
    else if (this.expanded() && !event.defaultPrevented) this.expand(false);
    // O foco caiu no <body> (clique no que não recebe foco, botão que sumiu): o Esc ainda é daqui.
    else if (event.target === document.body && this.within && !event.defaultPrevented) this.escapeView(event);
  }

  protected arrows(event: KeyboardEvent, node: PlacedNode): void {
    const direction = event.altKey ? ARROWS[event.key] : undefined;
    if (!direction || !this.movable()) return;
    event.preventDefault();
    const base = this.base();
    if (!base) return;
    if (this.why()) return this.announce.set(this.why());
    if (node.inside) return this.announce.set('Abra o grupo para mover as caixas dele.');
    const next = nudgeNode(base, this.positions()[base.direction], node.node.id, direction);
    if (next) this.keep(base, next, `${node.node.label} movida ${direction.to}.`, node.node.id);
    else this.announce.set('Não há lugar livre nessa direção.');
  }

  protected arrange(): void {
    this.announce.set('As caixas voltaram ao lugar automático.');
    this.moved.emit(noPositions());
  }

  private dropPoint(node: PlacedNode, drag: Drag): { x: number; y: number } {
    return { x: node.x + drag.dx / this.zoom(), y: node.y + drag.dy / this.zoom() };
  }

  private keep(base: DiagramLayout, next: DiagramPositions['LR'], message: string, id: string): void {
    const before = this.placement()!.shift;
    const after = applyPositions(base, next).shift;
    const all = { ...this.positions(), [base.direction]: next };
    // Caixas que o arquiteto tirou saem do arquivo agora, numa gravação pedida pela pessoa.
    const ids = new Set(this.diagram().nodes.map((n) => n.id));
    const known = (map: DiagramPositions['LR']) => Object.fromEntries(Object.entries(map).filter(([id]) => ids.has(id)));
    this.moved.emit({ LR: known(all.LR), TB: known(all.TB) });
    this.announce.set(message);
    // Quando o desenho inteiro desliza para caber à esquerda ou acima, a rolagem acompanha.
    const zoom = this.zoom();
    requestAnimationFrame(() => {
      this.frame().nativeElement.scrollBy((after.x - before.x) * zoom, (after.y - before.y) * zoom);
      this.reveal(id);
    });
  }

  /** A caixa solta perto da borda continua à vista, sem rolar a página. */
  private reveal(id: string): void {
    const frame = this.frame().nativeElement;
    const box = frame.querySelector(`[data-node="${id}"]`)?.getBoundingClientRect();
    if (!box) return;
    const edge = frame.getBoundingClientRect();
    const past = (start: number, end: number, from: number, to: number) => Math.min(0, start - from - 8) || Math.max(0, end - to + 8);
    frame.scrollBy(past(box.left, box.right, edge.left, edge.right), past(box.top, box.bottom, edge.top, edge.bottom));
  }

  protected startPan(event: PointerEvent): void {
    if (event.button !== 0 || (event.target as Element).closest('.no')) return;
    // O botão pode ter sido solto fora do quadro.
    this.held = null;
    const frame = this.frame().nativeElement;
    frame.setPointerCapture(event.pointerId);
    this.panning.set({ x: event.clientX, y: event.clientY, left: frame.scrollLeft, top: frame.scrollTop });
  }

  protected pan(event: PointerEvent): void {
    const start = this.panning();
    if (start) this.frame().nativeElement.scrollTo(start.left - event.clientX + start.x, start.top - event.clientY + start.y);
  }
}

function addFootnote(svg: SVGSVGElement, note: string): void {
  const [, , width = 0, height = 0] = svg.getAttribute('viewBox')!.split(' ').map(Number);
  const box = footnoteBox(note, { width, height });
  svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
  box.lines.forEach((line, i) => {
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('class', 'nota');
    text.setAttribute('x', String(box.x));
    text.setAttribute('y', String(box.top + 12 + i * FOOTNOTE_LINE));
    text.textContent = line;
    svg.append(text);
  });
}

function clamp(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}
