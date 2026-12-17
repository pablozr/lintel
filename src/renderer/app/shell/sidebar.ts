import { Component, inject, input, signal } from '@angular/core';
import type { ProjectSummary } from '../../../shared/contracts';
import { dotClass, statusLabel } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';

/** Projetos como grupos e, dentro de cada um, as etapas como threads (estilo T3 Code). */
@Component({
  selector: 'app-sidebar',
  template: `
    <div class="topo">
      <span class="marca">Lintel</span>
      <button class="btn btn-ghost" title="Novo projeto" data-testid="new-project" (click)="ws.show({ kind: 'novo' })">
        <svg viewBox="0 0 24 24"><path [attr.d]="icons.plus" /></svg>
      </button>
    </div>

    <nav class="lista">
      @for (project of ws.active(); track project.id) {
        <section class="grupo">
          <button class="projeto" [class.aberto]="isOpen(project)" (click)="ws.open(project.id)" [title]="project.dir">
            {{ project.name }}
          </button>
          @for (stage of project.stages; track stage.id) {
            <button
              class="thread"
              [class.ativa]="isActive(project, stage.id)"
              [title]="stage.label + ': ' + statusLabel[stage.status]"
              (click)="ws.open(project.id, stage.id)"
            >
              <span class="dot" [class]="dotClass(stage, project.stages)"></span>
              <span class="nome">{{ stage.label }}</span>
              @if (stage.status !== 'nao-iniciada') {
                <span class="estado">{{ statusLabel[stage.status] }}</span>
              }
            </button>
          }
        </section>
      } @empty {
        <p class="vazio caption">Nenhum projeto ainda.</p>
      }

      @if (ws.archived().length) {
        <button class="projeto arquivados" (click)="showArchived.set(!showArchived())">
          Arquivados ({{ ws.archived().length }})
        </button>
        @if (showArchived()) {
          @for (project of ws.archived(); track project.id) {
            <button class="thread" [title]="project.dir" (click)="ws.open(project.id)">
              <span class="nome">{{ project.name }}</span>
            </button>
          }
        }
      }
    </nav>

    <div class="rodape">
      <button class="btn btn-ghost" data-testid="open-settings" (click)="ws.show({ kind: 'configuracoes' })">
        <svg viewBox="0 0 24 24"><path [attr.d]="icons.settings" /></svg>
        Configurações
      </button>
      <span class="caption mono" data-testid="app-version">{{ version() }}</span>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      width: 244px;
      flex: none;
      background: var(--sidebar);
      border-right: 1px solid var(--border);
    }
    .topo {
      height: 44px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 var(--space-2) 0 var(--space-4);
    }
    .marca {
      font-weight: 600;
      letter-spacing: -0.025em;
    }
    .lista {
      flex: 1;
      overflow-y: auto;
      padding: var(--space-2);
    }
    .grupo + .grupo {
      margin-top: var(--space-3);
    }
    .projeto,
    .thread {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      text-align: left;
      cursor: pointer;
    }
    .projeto {
      height: 28px;
      padding: 0 var(--space-2);
      font: var(--font-caption);
      color: var(--text-subtle);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .projeto.aberto {
      color: var(--text);
    }
    .arquivados {
      margin-top: var(--space-4);
    }
    .thread {
      height: 30px;
      padding: 0 var(--space-2) 0 var(--space-4);
      font: var(--font-ui);
      color: var(--text-muted);
      transition: background var(--motion-fast) var(--motion-easing);
    }
    .thread:hover {
      background: var(--hover);
    }
    .thread.ativa {
      background: var(--hover);
      color: var(--text);
    }
    .nome {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .estado {
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    .vazio {
      padding: var(--space-2);
    }
    .rodape {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--space-2);
      border-top: 1px solid var(--border);
    }
  `,
})
export class Sidebar {
  protected readonly ws = inject(Workspace);
  protected readonly icons = icons;
  protected readonly statusLabel = statusLabel;
  protected readonly dotClass = dotClass;
  protected readonly showArchived = signal(false);
  readonly version = input('');

  protected isOpen(project: ProjectSummary): boolean {
    return this.ws.openProject()?.id === project.id;
  }

  protected isActive(project: ProjectSummary, stage: string): boolean {
    const view = this.ws.view();
    return view.kind === 'projeto' && view.id === project.id && view.stage === stage;
  }
}
