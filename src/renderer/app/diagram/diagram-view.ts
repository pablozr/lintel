import { ChangeDetectorRef, Component, computed, effect, ElementRef, inject, input, model, output, signal, untracked, viewChild } from '@angular/core';
import type { Diagram } from '../../../shared/diagram';
import { icons } from '../core/icons';
import {
  GROUP_HEADER,
  LABEL_LINE,
  createLayoutCache,
  pickLayout,
  NODE_LINE,
  NODE_PAD,
  NODE_TEXT_X,
  TILE,
  TILE_X,
  type DiagramLayout,
  type PlacedNode,
} from './diagram-layout';
import { DIAGRAM_CSS } from './diagram-style';

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2.5;
/** Abaixo disso o texto de 13px não se lê: o quadro abre com rolagem em vez de encolher mais. */
const READABLE_ZOOM = 0.75;
const STEP = 1.2;
/** Acima disso o diagrama abre com os grupos recolhidos: primeiro a visão geral. */
const MANY_NODES = 16;
/** A folha da exportação: a mesma proporção de um slide. */
const SLIDE = { width: 1920, height: 1080 };

const KIND_LABEL = { client: 'cliente', service: 'serviço', db: 'banco de dados', queue: 'fila', external: 'serviço externo' } as const;

/** O diagrama desenhado: escolher um nó, aproximar (botões ou Ctrl+roda) e arrastar o fundo. */
@Component({
  selector: 'app-diagram-view',
  host: { '[class.ampliado]': 'expanded()', '(document:keydown.escape)': 'expanded() && expand(false)' },
  template: `
    <div class="barra">
      <ng-content />
      @if (diagram().groups.length > 1) {
        <button class="btn btn-ghost" data-testid="diagram-fold" (click)="foldAll(!closed().size)">{{ closed().size ? 'Abrir grupos' : 'Recolher grupos' }}</button>
      }
      <button class="btn btn-ghost icone" title="Afastar (Ctrl+roda)" aria-label="Afastar" (click)="scale(1 / step)">
        <svg viewBox="0 0 24 24"><path [attr.d]="icons.minus" /></svg>
      </button>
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
    <div class="quadro" #frame [class.arrastando]="panning()" (wheel)="wheel($event)" (pointerdown)="startPan($event)" (pointermove)="pan($event)" (pointerup)="panning.set(null)" (pointercancel)="panning.set(null)">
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
              <rect [attr.x]="g.x" [attr.y]="g.y" [attr.width]="g.width" [attr.height]="g.height" rx="10" />
              <text [attr.x]="g.x + 16" [attr.y]="g.y + groupText">{{ g.label }}</text>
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
                <rect class="alvo" [attr.x]="g.x + g.width - 32" [attr.y]="g.y + 7" width="24" height="24" rx="6" />
                <path [attr.d]="icons.minus" [attr.transform]="iconAt(g.x + g.width - 27, g.y + 12, 14)" />
              </g>
            </g>
          }
          @for (e of l.edges; track $index) {
            <g class="seta" [class.dentro]="e.group !== null" [class.ligada]="linked() === e.from || linked() === e.to" [class.apagada]="dimmed(e.from, e.to)">
              <path [attr.d]="e.path" />
              <path class="ponta" [attr.d]="e.arrow" />
              <rect [attr.x]="e.label.x" [attr.y]="e.label.y" [attr.width]="e.label.width" [attr.height]="e.label.height" rx="3" />
              @for (line of e.label.lines; track $index; let i = $index) {
                <text [attr.x]="e.label.x + e.label.width / 2" [attr.y]="e.label.y + 13 + i * labelLine">{{ line }}</text>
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
              [class.chokepoint]="n.node.chokepoint"
              [class.apagada]="far(n.node.id)"
              [class.escolhido]="selected() === n.node.id"
              (click)="choose(n)"
              (keydown.enter)="choose(n)"
              (keydown.space)="choose(n); $event.preventDefault()"
            >
              @if (n.inside) {
                <rect class="pilha" [attr.x]="n.x + 4" [attr.y]="n.y + 4" [attr.width]="n.width" [attr.height]="n.height" rx="8" />
              }
              <rect class="caixa" [attr.x]="n.x" [attr.y]="n.y" [attr.width]="n.width" [attr.height]="n.height" rx="8" />
              <rect class="ladrilho" [attr.x]="n.x + tileX" [attr.y]="n.y + (n.height - tile) / 2" [attr.width]="tile" [attr.height]="tile" rx="6" />
              <path class="simbolo" [attr.d]="n.inside ? icons.folder : icons[n.node.kind]" [attr.transform]="iconAt(n.x + tileX + 5, n.y + n.height / 2 - 8, 16)" />
              @for (line of n.lines; track $index; let i = $index) {
                <text [attr.x]="n.x + textX" [attr.y]="n.y + pad + 13.5 + i * nodeLine">{{ line }}</text>
              }
              @if (n.inside) {
                <text class="detalhe" [attr.x]="n.x + textX" [attr.y]="n.y + pad + 13.5 + n.lines.length * nodeLine">{{ n.inside === 1 ? '1 item' : n.inside + ' itens' }}</text>
              }
              @if (n.node.chokepoint) {
                <path class="aviso" [attr.d]="icons.alert" [attr.transform]="iconAt(n.x + n.width - 23, n.y + n.height / 2 - 7, 14)" />
              }
            </g>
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
      flex: none;
      margin: auto;
      font-family: var(--font-sans);
    }
    .no {
      cursor: pointer;
      outline: 0;
    }
    .no .caixa {
      transition: stroke var(--motion-fast) var(--motion-easing);
    }
    .no:hover .caixa {
      stroke: var(--text-muted);
    }
    .no.chokepoint:hover .caixa {
      stroke: var(--warning);
    }
    .no:focus-visible .caixa,
    .no.escolhido .caixa,
    .no.chokepoint.escolhido .caixa {
      stroke: var(--accent);
      stroke-width: 2;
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
    .seta {
      transition: opacity var(--motion-fast) var(--motion-easing);
    }
    .no.apagada {
      opacity: 0.4;
    }
    .seta.apagada {
      opacity: 0.25;
    }
    .falhou {
      padding: var(--space-4);
    }
    .barra {
      display: flex;
      align-items: center;
      gap: 2px;
      min-height: 28px;
      margin-bottom: var(--space-1);
    }
    :host(.ampliado) {
      position: fixed;
      inset: 40px 0 0;
      z-index: 20;
      display: flex;
      flex-direction: column;
      padding: var(--space-2) var(--space-4) var(--space-4);
      background: var(--canvas);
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

  protected readonly icons = icons;
  protected readonly step = STEP;
  protected readonly tile = TILE;
  protected readonly tileX = TILE_X;
  protected readonly textX = NODE_TEXT_X;
  protected readonly pad = NODE_PAD;
  protected readonly nodeLine = NODE_LINE;
  protected readonly labelLine = LABEL_LINE;
  protected readonly groupText = GROUP_HEADER - 12;

  /** Os grupos recolhidos. */
  protected readonly closed = signal<ReadonlySet<string>>(new Set());
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly getLayouts = createLayoutCache();
  private layouts: DiagramLayout[] = [];
  /** A pessoa aproximou ou afastou: mudar a largura do painel não mexe mais no zoom. */
  private zoomed = false;
  protected readonly layout = signal<DiagramLayout | null>(null);
  protected readonly failed = signal('');
  protected readonly zoom = signal(1);
  protected readonly expanded = signal(false);
  protected readonly panning = signal<{ x: number; y: number; left: number; top: number } | null>(null);
  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');
  private readonly svg = viewChild<ElementRef<SVGSVGElement>>('svg');
  protected readonly linked = computed(() => {
    const id = this.selected();
    return id !== null && this.layout()?.nodes.some((n) => n.node.id === id) ? id : null;
  });

  constructor() {
    effect(() => {
      const { nodes, groups } = this.diagram();
      this.closed.set(new Set(!this.whole() && nodes.length > MANY_NODES && groups.length > 1 ? groups.map((g) => g.id) : []));
    });
    effect((onCleanup) => {
      const frame = this.frame().nativeElement;
      const observer = new ResizeObserver(() => !this.zoomed && this.fit());
      observer.observe(frame);
      onCleanup(() => observer.disconnect());
    });
    effect((onCleanup) => {
      const pending = this.getLayouts(this.diagram(), this.closed());
      let stale = false;
      onCleanup(() => (stale = true));
      pending.then(
        (layouts) => {
          if (stale) return;
          this.failed.set('');
          this.layouts = layouts;
          untracked(() => this.fit());
          this.drawn.emit('');
        },
        (error: unknown) => {
          if (stale) return;
          this.layouts = [];
          this.layout.set(null);
          this.failed.set(error instanceof Error ? error.message : String(error));
          this.drawn.emit(this.failed());
        },
      );
    });
  }

  /** Uma cópia do desenho na direção que enche melhor um slide, com os grupos como estão na tela. */
  slide(): SVGSVGElement | null {
    const shown = this.layout();
    if (!shown) return null;
    // Troca, copia e volta na mesma tarefa: o navegador não chega a pintar.
    this.layout.set(pickLayout(this.layouts, SLIDE));
    this.cdr.detectChanges();
    const copy = this.svg()?.nativeElement.cloneNode(true) as SVGSVGElement | undefined;
    this.layout.set(shown);
    this.cdr.detectChanges();
    return copy ?? null;
  }

  protected fold(id: string, close: boolean): void {
    const closed = new Set(this.closed());
    if (close) closed.add(id);
    else closed.delete(id);
    this.setClosed(closed);
  }

  protected foldAll(close: boolean): void {
    this.setClosed(new Set(close ? this.diagram().groups.map((g) => g.id) : []));
  }

  private setClosed(closed: ReadonlySet<string>): void {
    const chosen = this.diagram().nodes.find((n) => n.id === this.selected());
    if (chosen?.group && closed.has(chosen.group)) this.selected.set(null);
    this.zoomed = false;
    this.closed.set(closed);
  }

  protected choose(placed: PlacedNode): void {
    const id = placed.node.id;
    if (placed.inside) return this.fold(id, false);
    // Ampliado, os detalhes do nó ficam embaixo do quadro: escolher um volta ao documento.
    if (this.expanded()) this.expand(false);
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

  protected describe({ node, inside }: PlacedNode): string {
    if (inside) return `${node.label}, grupo recolhido, ${inside} itens${node.chokepoint ? ', com chokepoint' : ''}`;
    return `${node.label}, ${KIND_LABEL[node.kind]}${node.chokepoint ? ', chokepoint' : ''}`;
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
    const width = frame.offsetWidth - 2;
    if (!this.layouts.length || width <= 0) return;
    // No documento, a altura vai até o limite do CSS; ampliado, é a do quadro.
    const height = this.expanded() ? frame.offsetHeight - 2 : Math.min(innerHeight * 0.62, 640);
    const layout = pickLayout(this.layouts, { width, height });
    const fits = Math.min(width / layout.width, height / layout.height, this.expanded() ? 1.5 : 1);
    this.layout.set(layout);
    this.zoom.set(Math.max(READABLE_ZOOM, fits));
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

  protected startPan(event: PointerEvent): void {
    if (event.button !== 0 || (event.target as Element).closest('.no')) return;
    const frame = this.frame().nativeElement;
    frame.setPointerCapture(event.pointerId);
    this.panning.set({ x: event.clientX, y: event.clientY, left: frame.scrollLeft, top: frame.scrollTop });
  }

  protected pan(event: PointerEvent): void {
    const start = this.panning();
    if (start) this.frame().nativeElement.scrollTo(start.left - event.clientX + start.x, start.top - event.clientY + start.y);
  }
}

function clamp(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}
