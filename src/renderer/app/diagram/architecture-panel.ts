import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type { AnsweredHunch, ArchitectureView, DiagramFormat } from '../../../shared/contracts';
import { noPositions, type DiagramPositions } from '../../../shared/diagram-positions';
import { matchHunches } from '../../../shared/hunch-match';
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

const FORMATS: { id: DiagramFormat; label: string }[] = [
  { id: 'png', label: 'PNG' },
  { id: 'svg', label: 'SVG' },
  { id: 'pdf', label: 'PDF' },
];

/** O diagrama e o que está por trás dele: as decisões, os chokepoints e a constituição. */
@Component({
  selector: 'app-architecture-panel',
  imports: [CodeChanges, ConstitutionEditor, DecisionList, DiagramView],
  host: {
    '[class.fora]': "shown() === 'texto'",
    '[class.desenho]': "shown() === 'diagrama'",
  },
  template: `
    @if (view(); as v) {
      @let tab = shown();
      @if (v.problems.length) {
        <details class="problemas" data-testid="architecture-problems" [open]="tab === 'diagrama' && !v.diagram">
          <summary>
            <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.alert" /></svg>
            {{ v.problems.length === 1 ? '1 ponto a corrigir' : v.problems.length + ' pontos a corrigir' }} na arquitetura
          </summary>
          <ul>
            @for (problem of v.problems; track problem) {
              <li>{{ problem }}</li>
            }
          </ul>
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
            <span rodape class="caption dica">{{ node() ? '' : drawn.viewName() ? 'Clique num grupo para abrir, ou num nó para ver as decisões dele.' : 'Clique num nó para ver as decisões dele; arraste para mudar de lugar.' }}</span>
            <span rodape class="exportar">
              <span class="caption">
                @if (exported(); as file) {
                  <span data-testid="diagram-saved" [title]="file">Diagrama salvo</span>
                } @else {
                  Salvar diagrama
                }
              </span>
              @for (format of formats; track format.id) {
                <button class="btn btn-ghost" [attr.data-testid]="'diagram-export-' + format.id" [disabled]="busy()" (click)="export(format.id)">{{ format.label }}</button>
              }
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
      margin-right: var(--space-2);
      font-weight: 400;
    }
    app-diagram-view .dica {
      flex: 0 1 auto;
      padding-inline: var(--space-2);
    }
    /* Sem poder mover, o motivo toma o lugar da dica. */
    app-diagram-view.travado .dica {
      display: none;
    }
    app-diagram-view .dica:empty {
      visibility: hidden;
    }
    .exportar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px;
      margin-left: auto;
    }
    app-diagram-view .exportar .caption {
      margin-inline: var(--space-2);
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
  private readonly answered = signal<AnsweredHunch[]>([]);
  /** Casa com todas as decisões, não só as da caixa: a que melhor corresponde pode não estar nela. */
  protected readonly hunches = computed(() => matchHunches(this.answered(), this.view()?.architecture?.decisions ?? []));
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
    inject(DestroyRef).onDestroy(() => {
      stop();
      void this.saver.leave();
    });
  }

  protected load(): void {
    const id = this.projectId();
    void this.ws.run(async () => {
      // Contado antes da espera: uma caixa movida durante a gravação não está no arquivo que vai ser lido.
      const moves = this.moves;
      // Ler antes de a última posição ser gravada traria a caixa de volta.
      await this.saver.write();
      // O palpite é um extra: se a leitura dele falhar, a arquitetura aparece sem ele.
      const [view, answered] = await Promise.all([this.api.artifacts.architecture(id), this.api.hunch.answered(id).catch(() => [])]);
      if (id !== this.projectId()) return;
      // O mesmo diagrama continua o mesmo objeto: não desenha de novo nem recolhe os grupos.
      const shown = this.view()?.diagram;
      if (shown && JSON.stringify(shown) === JSON.stringify(view.diagram)) view.diagram = shown;
      this.view.set(view);
      this.answered.set(answered);
      // Item que sumiu sai da escolha: voltando depois, não abre os detalhes sozinho.
      if (!view.architecture || !view.diagram?.nodes.some((n) => n.id === this.selected())) this.selected.set(null);
      if (moves === this.moves) this.positions.set(view.positions);
    });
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
