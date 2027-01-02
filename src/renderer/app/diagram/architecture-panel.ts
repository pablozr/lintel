import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, effect, ElementRef, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type { ArchitectureView, DecisionHunch, DiagramFormat, HunchesBeside } from '../../../shared/contracts';
import { decisionsVersion } from '../../../shared/decisions-version';
import { noPositions, type DiagramPositions } from '../../../shared/diagram-positions';
import { LINTEL_API } from '../core/api';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import { type ArchitectureItem, DecisionList } from './architecture-details';
import { CodeChanges } from './code-changes';
import { ConstitutionEditor } from './constitution-editor';
import { exportData } from './diagram-export';
import { DiagramView } from './diagram-view';
import { PositionSaver } from './position-saver';

const BUSY = 'O agente está trabalhando neste projeto. Espere ele terminar para mover as caixas.';

const FORMATS: { id: DiagramFormat; label: string; use: string }[] = [
  { id: 'png', label: 'PNG', use: 'Imagem para colar' },
  { id: 'svg', label: 'SVG', use: 'Amplia sem perder nitidez' },
  { id: 'pdf', label: 'PDF', use: 'Página para imprimir' },
];

/** O diagrama e o que está por trás dele: as decisões, os chokepoints e a constituição. */
@Component({
  selector: 'app-architecture-panel',
  imports: [CodeChanges, ConstitutionEditor, DecisionList, DiagramView, NgTemplateOutlet],
  host: {
    '[class.fora]': "shown() === 'texto'",
    '[class.desenho]': "shown() === 'diagrama'",
  },
  template: `
    @if (view(); as v) {
      @let tab = shown();
      <ng-template #problems>
        <ul>
          @for (problem of v.problems; track problem) {
            <li>{{ problem }}</li>
          }
        </ul>
      </ng-template>
      <!-- Com o desenho na tela, eles ficam na linha de avisos dele. -->
      @if (v.problems.length && !(tab === 'diagrama' && v.diagram)) {
        <details class="problemas" data-testid="architecture-problems" [open]="tab === 'diagrama' && !v.diagram">
          <summary>
            <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.alert" /></svg>
            {{ problemsTitle(v.problems.length) }} na arquitetura
          </summary>
          <ng-container [ngTemplateOutlet]="problems" />
        </details>
      }
      <!-- Escondido, não destruído: o zoom, os grupos abertos e o arraste continuam como estavam. -->
      @if (v.diagram; as diagram) {
        <section class="quadro-diagrama" [class.fora]="tab !== null && tab !== 'diagrama'">
          <app-diagram-view
            #drawn
            [diagram]="diagram"
            [views]="true"
            [full]="tab === 'diagrama'"
            [(selected)]="selected"
            [positions]="positions()"
            [movable]="true"
            [blocked]="v.positionsProblem ?? (v.agentActive ? busyReason : '')"
            (moved)="move($event)"
          >
            @if (v.problems.length) {
              <span aviso class="flutua" data-testid="architecture-problems">
                <button type="button" class="btn btn-ghost alerta" popovertarget="pontos-a-corrigir">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.alert" /></svg>
                  {{ problemsTitle(v.problems.length) }}
                </button>
                <div id="pontos-a-corrigir" class="menu lista" popover tabindex="0" role="group" aria-label="Pontos a corrigir">
                  <ng-container [ngTemplateOutlet]="problems" />
                </div>
              </span>
            }
            <span aviso class="caption" role="status">
              @if (exported(); as file) {
                <span data-testid="diagram-saved" [title]="file">Diagrama salvo</span>
              }
            </span>
            @if (!drawn.viewName()) {
              <span aviso class="caption dica" [class.calada]="node()">Clique num nó para ver as decisões dele; arraste para mudar de lugar.</span>
            }
            <span class="flutua">
              <button type="button" class="btn btn-ghost" data-testid="diagram-save" popovertarget="salvar-diagrama">
                Salvar<span class="so-leitor"> diagrama</span>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.chevronDown" /></svg>
              </button>
              <div #formatList id="salvar-diagrama" class="menu formatos" popover tabindex="-1" role="group" aria-label="Salvar diagrama como">
                @for (format of formats; track format.id) {
                  <button type="button" [attr.data-testid]="'diagram-export-' + format.id" [disabled]="busy()" (click)="formatList.hidePopover(); export(format.id)">
                    {{ format.label }}<small>{{ format.use }}</small>
                  </button>
                }
              </div>
            </span>
          </app-diagram-view>
        </section>
      } @else if (tab === 'diagrama') {
        <p class="sem-diagrama" role="status">Não há um diagrama válido para desenhar. O texto da arquitetura está na vista Texto.</p>
      }
      <div class="abaixo" [class.fora]="tab === 'diagrama'">
        @if (tab === 'decisoes') {
          <header>
            <h2 class="doc-title">Decisões técnicas</h2>
            <p class="papel">O que foi escolhido e por quê. Cada decisão aceita vira regra para os devs.</p>
          </header>
        }
        <app-code-changes [projectId]="projectId()" [revision]="v" />
        @if (v.architecture; as a) {
          @if (tab === null) {
            <section data-testid="architecture-details">
              <h3 class="titulo">Decisões</h3>
              <app-decision-list [decisions]="a.decisions" [hunches]="hunches()" [textOf]="textOf" (requirement)="requirement.emit($event)" />
            </section>
          } @else if (tab === 'decisoes') {
            <app-decision-list [decisions]="a.decisions" [hunches]="hunches()" [textOf]="textOf" (requirement)="requirement.emit($event)" />
          }
        }
        <app-constitution-editor [projectId]="projectId()" [rules]="v.constitution" [suggestions]="v.suggestions" (saved)="load()" />
      </div>
    }
  `,
  styles: `
    :host,
    .abaixo {
      display: flex;
      flex-direction: column;
      gap: var(--space-6);
    }
    :host(.desenho) {
      gap: 0;
    }
    :host(.fora),
    .fora {
      display: none;
    }
    :host(.desenho) .quadro-diagrama {
      flex: 1;
      min-height: 280px;
    }
    :host(.desenho) .problemas {
      flex: none;
      max-height: 40%;
      overflow-y: auto;
      padding: var(--space-2) var(--space-4);
      border-bottom: 1px solid var(--hair);
    }
    .sem-diagrama {
      margin: var(--space-6) var(--space-4);
      color: var(--text-muted);
      text-align: center;
    }
    app-diagram-view .caption {
      padding: 0 var(--space-2);
      color: var(--text-muted);
      font-weight: 400;
    }
    app-diagram-view .caption:empty {
      position: absolute;
    }
    /* Sem poder mover, o motivo toma o lugar da dica. */
    app-diagram-view.travado .dica {
      display: none;
    }
    /* Com um item escolhido a dica se cala, mas guarda o lugar: o desenho não pula. */
    .calada {
      visibility: hidden;
    }
    .flutua {
      display: inline-flex;
    }
    .alerta,
    .alerta:hover:not(:disabled) {
      color: var(--warning);
    }
    .btn:has(+ :popover-open) {
      background: var(--selected);
    }
    /* Na camada de cima do navegador: nem o quadro nem a coluna cortam. Abre para o lado com mais altura
       e rola dentro dela; se não cabe alinhado ao botão, vira para o outro lado ou desliza até caber. */
    .menu {
      position: fixed;
      position-anchor: auto;
      inset: auto;
      margin: var(--space-1) 0;
      color: var(--text);
      position-try: most-height flip-block, flip-inline, flip-block flip-inline, bottom span-all, top span-all;
      max-width: 100%;
      max-height: calc(100% - 2 * var(--space-1));
      overflow-y: auto;
    }
    .formatos {
      position-area: bottom span-left;
    }
    .formatos:focus {
      outline: 0;
    }
    .formatos small {
      margin-left: auto;
      padding-left: var(--space-4);
      font: var(--font-caption);
      color: var(--text-muted);
    }
    .lista {
      position-area: bottom span-right;
      width: 480px;
      min-width: min(320px, 100vw);
      max-height: min(50vh, 100% - 2 * var(--space-1));
      padding: var(--space-3) var(--space-4);
    }
    /* A lista recebe o foco para rolar pelo teclado; por dentro, o anel não é cortado pela janela. */
    .lista:focus-visible {
      outline-offset: -2px;
    }
    .lista ul {
      padding-left: 18px;
      font: var(--font-ui);
    }
    .lista li + li {
      margin-top: var(--space-2);
    }
    .so-leitor {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .doc-title {
      margin: 0 0 var(--space-1);
    }
    .titulo {
      margin: 0;
      font: 600 15px/28px var(--font-sans);
    }
    p,
    ul {
      margin: 0;
      font: var(--font-body);
    }
    .papel {
      color: var(--text-muted);
    }
    summary {
      display: flex;
      align-items: center;
      list-style: none;
      cursor: pointer;
    }
    .problemas summary {
      gap: var(--space-2);
      color: var(--warning);
      font: var(--font-ui);
    }
    .problemas ul {
      margin-top: var(--space-2);
      padding-left: 18px;
      color: var(--text-muted);
    }
  `,
})
export class ArchitecturePanel {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly icons = icons;
  protected readonly formats = FORMATS;
  protected readonly busyReason = BUSY;

  readonly projectId = input.required<string>();
  /** A vista escolhida na barra da etapa; `null` é a página corrida da etapa ainda sem documento. */
  readonly shown = input<'diagrama' | 'decisoes' | 'texto' | null>(null);
  /** Muda quando os arquivos da etapa podem ter mudado. */
  readonly revision = input<unknown>(0);
  /** Pediram para ver um requisito. */
  readonly requirement = output<string>();

  protected readonly view = signal<ArchitectureView | null>(null);
  private readonly beside = signal<HunchesBeside | null>(null);
  protected readonly hunches = computed(() => hunchesOn(this.beside(), this.view()));
  protected readonly selected = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly exported = signal('');
  private readonly drawing = viewChild(DiagramView);
  protected readonly positions = signal<DiagramPositions>(noPositions());
  private moves = 0;
  private readonly saver = new PositionSaver((projectId, positions, commit) => this.save(projectId, positions, commit));

  protected readonly node = computed(() => this.view()?.diagram?.nodes.find((n) => n.id === this.selected()) ?? null);
  /** O que o painel da direita mostra da caixa escolhida. */
  readonly item = computed(() => this.describeItem());

  constructor() {
    effect(() => {
      this.projectId();
      untracked(() => {
        void this.saver.leave();
        this.positions.set(noPositions());
        this.view.set(null);
        this.selected.set(null);
        this.exported.set('');
      });
    });
    effect(() => {
      this.projectId();
      this.revision();
      untracked(() => this.load());
    });
    // Enquanto o agente trabalha, o diagrama não se mexe.
    const stop = this.api.workflow.onEvent((e) => {
      if (e.event.type === 'estado' && e.projectId === this.projectId()) this.load();
    });
    // Na captura: chega antes do Esc que sobe um nível ou sai da tela ampliada.
    const escape = (event: KeyboardEvent) => this.closeFloat(event);
    document.addEventListener('keydown', escape, true);
    inject(DestroyRef).onDestroy(() => {
      stop();
      document.removeEventListener('keydown', escape, true);
      void this.saver.leave();
    });
  }

  protected problemsTitle(count: number): string {
    return count === 1 ? '1 ponto a corrigir' : `${count} pontos a corrigir`;
  }

  /** Esc com um flutuante à vista fecha só ele, onde quer que esteja o foco. */
  protected closeFloat(event: KeyboardEvent): void {
    const float = event.key === 'Escape' ? this.host.nativeElement.querySelector<HTMLElement>('.menu:popover-open') : null;
    if (!float?.checkVisibility({ visibilityProperty: true })) return;
    event.preventDefault();
    event.stopPropagation();
    float.hidePopover();
    (float.previousElementSibling as HTMLElement).focus();
  }

  protected load(): void {
    const id = this.projectId();
    void this.ws.run(async () => {
      // Contado antes da espera: uma caixa movida durante a gravação não está no arquivo que vai ser lido.
      const moves = this.moves;
      // Ler antes de a última posição ser gravada traria a caixa de volta.
      await this.saver.write();
      const view = await this.api.artifacts.architecture(id);
      if (id !== this.projectId()) return;
      // O mesmo diagrama continua o mesmo objeto: não desenha de novo nem recolhe os grupos.
      const shown = this.view()?.diagram;
      if (shown && JSON.stringify(shown) === JSON.stringify(view.diagram)) view.diagram = shown;
      this.view.set(view);
      // Item que sumiu sai da escolha: voltando depois, não abre os detalhes sozinho.
      if (!view.architecture || !view.diagram?.nodes.some((n) => n.id === this.selected())) this.selected.set(null);
      if (moves === this.moves) this.positions.set(view.positions);
    });
    // O palpite é um extra e pode demorar: a arquitetura não espera por ele nem avisa se falhar.
    const show = (beside: HunchesBeside | null) => id === this.projectId() && this.beside.set(beside);
    void this.api.hunch.beside(id).then(show, () => show(null));
  }

  protected move(positions: DiagramPositions): void {
    this.moves++;
    this.positions.set(positions);
    this.saver.move(this.projectId(), positions);
  }

  private save(projectId: string, positions: DiagramPositions, commit: boolean): Promise<boolean> {
    return this.ws.run(() => this.api.artifacts.saveDiagramPositions(projectId, positions, commit));
  }

  readonly textOf = (id: string): string => this.view()?.requirements.find((r) => r.id === id)?.text ?? 'Requisito não encontrado';

  private describeItem(): ArchitectureItem | null {
    const view = this.view();
    const node = view?.diagram?.nodes.find((n) => n.id === this.selected());
    if (!view?.architecture || !node) return null;
    const chokepoints = view.architecture.chokepoints.filter((c) => c.node === node.id);
    const cited = new Set(chokepoints.flatMap((c) => c.decisions));
    return {
      node,
      component: view.architecture.components.find((c) => c.node === node.id) ?? null,
      chokepoints,
      decisions: view.architecture.decisions.filter((d) => d.nodes.includes(node.id) || cited.has(d.id)),
      hunches: this.hunches(),
    };
  }

  /** Desmarca a caixa; com `refocus`, o foco volta para ela. */
  closeItem(refocus = false): void {
    const id = this.selected();
    this.selected.set(null);
    if (refocus && id !== null) this.drawing()?.focusNode(id);
  }

  protected async export(format: DiagramFormat): Promise<void> {
    const svg = this.drawing()?.slide();
    if (!svg) return;
    const viewName = this.drawing()!.viewName();
    this.busy.set(true);
    this.exported.set('');
    await this.ws.run(async () => {
      const file = await this.api.artifacts.exportDiagram(this.projectId(), format, await exportData(svg, format), viewName);
      if (file) this.exported.set(file);
    });
    this.busy.set(false);
  }
}

/** O palpite pelo ID da decisão. Ligado a outras decisões que não as da tela, não aparece. */
export function hunchesOn(beside: HunchesBeside | null, view: ArchitectureView | null): ReadonlyMap<string, DecisionHunch> {
  const valid = beside?.version === decisionsVersion(view?.architecture?.decisions ?? []);
  return new Map((valid ? beside.hunches : []).map((hunch) => [hunch.decision, hunch]));
}
