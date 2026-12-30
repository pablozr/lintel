import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type { ArchitectureView, DiagramFormat } from '../../../shared/contracts';
import { noPositions, type DiagramPositions } from '../../../shared/diagram-positions';
import { LINTEL_API } from '../core/api';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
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
  imports: [CodeChanges, ConstitutionEditor, DiagramView],
  template: `
    @if (view(); as v) {
      @if (v.problems.length) {
        <details class="problemas" data-testid="architecture-problems">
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
      @if (v.diagram; as diagram) {
        <section>
          <app-diagram-view
            #drawn
            [diagram]="diagram"
            [views]="true"
            [(selected)]="selected"
            [positions]="positions()"
            [movable]="true"
            [blocked]="v.positionsProblem ?? (v.agentActive ? busyReason : '')"
            (moved)="move($event)"
          >
            <span class="caption dica">{{ node() ? '' : drawn.viewName() ? 'Clique num grupo para abrir, ou num nó para ver as decisões dele.' : 'Clique num nó para ver as decisões dele; arraste para mudar de lugar.' }}</span>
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
          </app-diagram-view>
        </section>
      }
      <app-code-changes [projectId]="projectId()" [revision]="v" />
      @if (v.architecture) {
        <section data-testid="architecture-details">
          @if (node(); as n) {
            <header>
              <h3 class="titulo">{{ n.label }}</h3>
              <button class="btn btn-ghost" (click)="selected.set(null)">Ver todas as decisões</button>
            </header>
            @if (component(); as c) {
              <p class="papel">{{ c.role }}</p>
              <p class="ids">
                @for (id of c.requirements; track id) {
                  <button class="id" [title]="textOf(id)" (click)="requirement.emit(id)">{{ id }}</button>
                }
              </p>
            }
            @for (point of chokepoints(); track $index) {
              <div class="choke" data-testid="chokepoint">
                <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.alert" /></svg>
                <p>{{ point.risk }}<span>{{ point.mitigation }}</span></p>
              </div>
            }
          } @else {
            <h3 class="titulo">Decisões</h3>
          }
          @for (d of decisions(); track d.id) {
            <details class="decisao" data-testid="decision" [open]="decisions().length === 1">
              <summary>
                <span class="mono codigo">{{ d.id }}</span>
                <span class="nome">{{ d.title }}</span>
                <svg class="icon seta" viewBox="0 0 24 24"><path [attr.d]="icons.chevronDown" /></svg>
              </summary>
              <div class="corpo">
                <p>{{ d.decision }}</p>
                <p class="motivo">{{ d.reason }}</p>
                <p class="ids">
                  @for (id of d.requirements; track id) {
                    <button class="id" [title]="textOf(id)" (click)="requirement.emit(id)">{{ id }}</button>
                  }
                </p>
                <h4>Descartado</h4>
                <ul>
                  @for (a of d.alternatives; track a.option) {
                    <li><strong>{{ a.option }}.</strong> {{ a.rejected }}</li>
                  }
                </ul>
                @if (d.tradeoffs.length) {
                  <h4>O que custa</h4>
                  <ul>
                    @for (t of d.tradeoffs; track t) {
                      <li>{{ t }}</li>
                    }
                  </ul>
                }
                <h4>Fontes</h4>
                <ul>
                  @for (s of d.sources; track s.url) {
                    <li><a [href]="s.url" target="_blank" rel="noreferrer" [title]="s.url">{{ s.title }}</a></li>
                  }
                </ul>
              </div>
            </details>
          } @empty {
            <p class="papel">Nenhuma decisão cita este nó.</p>
          }
        </section>
      }
      <app-constitution-editor [projectId]="projectId()" [rules]="v.constitution" [suggestions]="v.suggestions" (saved)="load()" />
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-6);
    }
    app-diagram-view .caption {
      margin-right: var(--space-2);
      font-weight: 400;
    }
    app-diagram-view .dica {
      flex: 1 1 100%;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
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
      margin-bottom: var(--space-2);
    }
    .ids {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1);
      margin: var(--space-2) 0;
    }
    .id {
      padding: 1px 6px;
      border: 0;
      border-radius: var(--radius-sm);
      background: var(--hover);
      color: var(--text-muted);
      font: 400 12px/18px var(--font-mono);
      cursor: pointer;
    }
    .id:hover {
      background: var(--selected);
      color: var(--text);
    }
    .choke {
      display: flex;
      gap: var(--space-2);
      padding: var(--space-2) 0;
    }
    .choke .icon {
      margin-top: 3px;
      color: var(--warning);
    }
    .choke span {
      display: block;
      color: var(--text-muted);
    }
    .decisao {
      border-top: 1px solid var(--hair);
    }
    summary {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      list-style: none;
      cursor: pointer;
    }
    .decisao summary {
      min-height: 40px;
      font: 500 14px/20px var(--font-sans);
    }
    .codigo {
      flex: none;
      color: var(--text-subtle);
    }
    .nome {
      flex: 1;
      padding: var(--space-2) 0;
    }
    .seta {
      color: var(--text-subtle);
      transition: transform var(--motion-fast) var(--motion-easing);
    }
    [open] > summary .seta {
      transform: rotate(180deg);
    }
    .corpo {
      padding: 0 28px var(--space-4) 0;
    }
    .motivo {
      margin-top: var(--space-2);
      color: var(--text-muted);
    }
    h4 {
      margin: var(--space-3) 0 2px;
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    .corpo ul,
    .problemas ul {
      padding-left: 18px;
    }
    a {
      color: var(--accent-ink);
    }
    .problemas summary {
      gap: var(--space-2);
      color: var(--warning);
      font: var(--font-ui);
    }
    .problemas ul {
      margin-top: var(--space-2);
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
  /** Muda quando os arquivos da etapa podem ter mudado. */
  readonly revision = input<unknown>(0);
  /** Pediram para ver um requisito. */
  readonly requirement = output<string>();

  protected readonly view = signal<ArchitectureView | null>(null);
  protected readonly selected = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly exported = signal('');
  private readonly drawing = viewChild(DiagramView);
  protected readonly positions = signal<DiagramPositions>(noPositions());
  private moves = 0;
  private readonly saver = new PositionSaver((projectId, positions, commit) => this.save(projectId, positions, commit));

  protected readonly node = computed(() => this.view()?.diagram?.nodes.find((n) => n.id === this.selected()) ?? null);
  protected readonly component = computed(() => this.view()?.architecture?.components.find((c) => c.node === this.node()?.id) ?? null);
  protected readonly chokepoints = computed(() => this.view()?.architecture?.chokepoints.filter((c) => c.node === this.node()?.id) ?? []);
  protected readonly decisions = computed(() => {
    const all = this.view()?.architecture?.decisions ?? [];
    const node = this.node();
    if (!node) return all;
    const cited = new Set(this.chokepoints().flatMap((c) => c.decisions));
    return all.filter((d) => d.nodes.includes(node.id) || cited.has(d.id));
  });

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
      const view = await this.api.artifacts.architecture(id);
      if (id !== this.projectId()) return;
      // O mesmo diagrama continua o mesmo objeto: não desenha de novo nem recolhe os grupos.
      const shown = this.view()?.diagram;
      if (shown && JSON.stringify(shown) === JSON.stringify(view.diagram)) view.diagram = shown;
      this.view.set(view);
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

  protected textOf(id: string): string {
    return this.view()?.requirements.find((r) => r.id === id)?.text ?? 'Requisito não encontrado';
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
