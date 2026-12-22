import { Component, computed, inject, input, signal } from '@angular/core';
import type { ProjectSummary } from '../../../shared/contracts';
import { currentStage, needsYou, statusLabel } from '../core/format';
import { icons } from '../core/icons';
import { Viewport } from '../core/viewport';
import { Workspace } from '../core/workspace';

const MODE_KEY = 'lintel.sidebar.modo';
/** Abaixo disto a sidebar recolhe sozinha, para o documento e a conversa caberem lado a lado. */
const AUTO_COLLAPSE_BELOW = 1440;

/** Automática (segue a largura da janela), fixa aberta ou fixa recolhida. */
type SidebarMode = 'auto' | 'aberta' | 'recolhida';

/** Sidebar da prévia: marca, busca, projetos com a etapa atual e o rodapé. Recolhe para 56px. */
@Component({
  selector: 'app-sidebar',
  host: { '[class.recolhida]': 'collapsed()', '[attr.data-version]': 'version()' },
  template: `
    <div class="topo arrastar">
      @if (!collapsed()) {
        <button class="inicio" title="Início" data-testid="go-home" (click)="ws.show({ kind: 'inicio' })">
          <svg class="marca" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="5" width="18" height="3.2" rx="1" />
            <rect x="5.5" y="9.5" width="3" height="10" rx="1" />
            <rect x="15.5" y="9.5" width="3" height="10" rx="1" />
          </svg>
          <span class="nome-app">Lintel</span>
        </button>
        <span class="espaco"></span>
        <button class="btn btn-ghost icone" title="Novo projeto" data-testid="new-project" (click)="ws.createFromFolder()">
          <svg viewBox="0 0 24 24"><path [attr.d]="icons.plus" /></svg>
        </button>
      }
      <button
        class="btn btn-ghost icone"
        data-testid="toggle-sidebar"
        [title]="toggleTitle()"
        [attr.aria-pressed]="collapsed()"
        (click)="toggle()"
      >
        <svg viewBox="0 0 24 24"><path [attr.d]="icons.sidebar" /></svg>
      </button>
    </div>

    <div class="corpo">
      @if (collapsed()) {
        <button class="btn btn-ghost icone solto" title="Início" data-testid="go-home" (click)="ws.show({ kind: 'inicio' })">
          <svg class="marca" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="5" width="18" height="3.2" rx="1" />
            <rect x="5.5" y="9.5" width="3" height="10" rx="1" />
            <rect x="15.5" y="9.5" width="3" height="10" rx="1" />
          </svg>
        </button>
      }
      <button class="busca" data-testid="open-palette" title="Buscar (Ctrl K)" (click)="ws.paletteOpen.set(true)">
        <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.search" /></svg>
        @if (!collapsed()) {
          <span>Buscar</span><kbd>Ctrl K</kbd>
        }
      </button>
      @if (collapsed()) {
        <button class="btn btn-ghost icone solto" title="Novo projeto" data-testid="new-project" (click)="ws.createFromFolder()">
          <svg viewBox="0 0 24 24"><path [attr.d]="icons.plus" /></svg>
        </button>
      }

      <nav class="lista" aria-label="Projetos">
        @if (!collapsed()) {
          <p class="secao">Projetos<span class="mono">{{ ws.active().length || '' }}</span></p>
        }
        @for (project of ws.active(); track project.id) {
          <button
            class="projeto"
            [class.ativo]="isOpen(project)"
            [title]="project.name + ' · ' + project.dir"
            (click)="ws.open(project.id)"
          >
            @if (collapsed()) {
              <span class="inicial" [class]="dot(project)">{{ initial(project) }}</span>
            } @else {
              <span class="d" [class]="dot(project)"></span>
              <span class="nome">{{ project.name }}</span>
              <em>{{ stageLabel(project) }}</em>
            }
          </button>
        } @empty {
          @if (!collapsed()) {
            <p class="vazio caption">Nenhum projeto ainda.</p>
          }
        }

        @if (showArchived() && !collapsed()) {
          <p class="secao">Arquivados</p>
          @for (project of ws.archived(); track project.id) {
            <button class="projeto arquivado" [class.ativo]="isOpen(project)" [title]="project.dir" (click)="ws.open(project.id)">
              <span class="d"></span>
              <span class="nome">{{ project.name }}</span>
            </button>
          }
        }
      </nav>

      <div class="rodape">
        <button
          class="btn btn-ghost"
          [class.icone]="collapsed()"
          [class.aqui]="ws.view().kind === 'configuracoes'"
          title="Configurações"
          data-testid="open-settings"
          (click)="ws.show({ kind: 'configuracoes' })"
        >
          <svg viewBox="0 0 24 24"><path [attr.d]="icons.settings" /></svg>
          @if (!collapsed()) {
            Configurações
          }
        </button>
        @if (!collapsed()) {
          @if (ws.archived().length) {
            <button class="link caption" (click)="showArchived.set(!showArchived())">
              {{ ws.archived().length }} {{ ws.archived().length === 1 ? 'arquivado' : 'arquivados' }}
            </button>
          }
          <span class="espaco"></span>
          <span class="caption mono versao" data-testid="app-version">{{ version() }}</span>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      width: 244px;
      flex: none;
      background: var(--sidebar);
      transition: width var(--motion-base) var(--motion-easing);
    }
    :host(.recolhida) {
      width: 56px;
    }
    .topo {
      height: 44px;
      flex: none;
      display: flex;
      align-items: center;
      gap: var(--space-2);
      padding: 0 var(--space-2) 0 var(--space-3);
    }
    :host(.recolhida) .topo {
      justify-content: center;
      padding: 0;
    }
    .inicio {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      height: 28px;
      margin-left: -6px;
      padding: 0 6px;
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text);
      cursor: pointer;
    }
    .inicio:hover {
      background: var(--hover);
    }
    .marca {
      width: 18px;
      height: 18px;
      flex: none;
      fill: currentColor;
    }
    .nome-app {
      font: 600 13px/18px var(--font-sans);
      letter-spacing: -0.025em;
    }
    /* Recolhida: Início e Novo projeto viram ícones na coluna, com a busca no meio. */
    .solto {
      align-self: center;
      width: 36px;
      height: 32px;
      margin-bottom: var(--space-2);
    }
    .solto .marca {
      fill: currentColor;
      stroke: none;
    }
    .corpo {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      padding: 6px var(--space-2) var(--space-2);
    }
    .busca {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      height: 30px;
      padding: 0 var(--space-2);
      margin-bottom: var(--space-3);
      border: 0;
      border-radius: var(--radius-md);
      --text-subtle: var(--text-muted);
      background: var(--hover);
      color: var(--text-subtle);
      font: var(--font-ui);
      cursor: pointer;
      white-space: nowrap;
    }
    :host(.recolhida) .busca {
      align-self: center;
      width: 36px;
      height: 32px;
      justify-content: center;
      background: transparent;
      padding: 0;
    }
    .busca:hover {
      color: var(--text);
      background: var(--selected);
    }
    .busca .icon {
      width: 14px;
      height: 14px;
    }
    .busca kbd {
      margin-left: auto;
    }
    .lista {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .secao {
      display: flex;
      justify-content: space-between;
      margin: 0;
      padding: 10px var(--space-2) var(--space-1);
      font: 500 11px/14px var(--font-sans);
      letter-spacing: 0.02em;
      color: var(--text-subtle);
    }
    .projeto {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      flex: none;
      height: 30px;
      padding: 0 var(--space-2) 0 10px;
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      text-align: left;
      cursor: pointer;
      transition: background var(--motion-fast) var(--motion-easing);
    }
    :host(.recolhida) .projeto {
      justify-content: center;
      height: 36px;
      padding: 0;
    }
    :host(.recolhida) .projeto.ativo {
      background: transparent;
      box-shadow: none;
    }
    .inicial {
      position: relative;
      width: 28px;
      height: 28px;
      display: grid;
      place-items: center;
      border-radius: var(--radius-md);
      background: var(--hover);
      font: 600 12px/1 var(--font-sans);
      color: var(--text-muted);
    }
    .ativo .inicial {
      background: var(--selected);
      color: var(--text);
    }
    /* Recolhida, quem espera você continua visível: o ponto no canto da inicial. */
    .inicial.esperando::after {
      content: '';
      position: absolute;
      top: -2px;
      right: -2px;
      width: 7px;
      height: 7px;
      border: 2px solid var(--sidebar);
      border-radius: 50%;
      background: var(--warning);
      box-sizing: content-box;
    }
    .projeto:hover {
      --text-subtle: var(--text-muted);
      background: var(--hover);
    }
    .projeto.ativo {
      --text-subtle: var(--text-muted);
      background: var(--selected);
      color: var(--text);
    }
    .projeto.ativo em {
      color: var(--text-muted);
    }
    .projeto.arquivado {
      color: var(--text-subtle);
    }
    .d {
      width: 6px;
      height: 6px;
      flex: none;
      border-radius: 50%;
      box-shadow: inset 0 0 0 1.5px var(--border-strong);
    }
    .d.atual {
      background: var(--accent);
      box-shadow: none;
    }
    .d.esperando {
      box-shadow: inset 0 0 0 1.5px var(--warning);
    }
    .d.feito {
      background: var(--text-subtle);
      box-shadow: none;
    }
    .nome {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    em {
      flex: none;
      font: 500 11px/14px var(--font-sans);
      font-style: normal;
      color: var(--text-subtle);
    }
    .vazio {
      margin: 0;
      padding: var(--space-2);
    }
    .rodape .aqui {
      background: var(--selected);
      color: var(--text);
    }
    .rodape {
      display: flex;
      align-items: center;
      gap: var(--space-1);
      padding-top: var(--space-2);
    }
    :host(.recolhida) .rodape {
      justify-content: center;
    }
    .link {
      border: 0;
      padding: 0 var(--space-1);
      background: transparent;
      cursor: pointer;
    }
    .link:hover {
      color: var(--text);
    }
    .versao {
      font-size: 11px;
    }
  `,
})
export class Sidebar {
  protected readonly ws = inject(Workspace);
  protected readonly icons = icons;
  protected readonly showArchived = signal(false);
  private readonly viewport = inject(Viewport);
  private readonly mode = signal<SidebarMode>(readMode());
  private readonly narrow = computed(() => this.viewport.width() < AUTO_COLLAPSE_BELOW);
  protected readonly collapsed = computed(() => (this.mode() === 'auto' ? this.narrow() : this.mode() === 'recolhida'));
  protected readonly toggleTitle = computed(() => {
    if (!this.collapsed()) return 'Recolher a barra lateral';
    return this.narrow() ? 'Abrir e manter aberta' : 'Abrir a barra lateral';
  });
  readonly version = input('');

  protected initial(project: ProjectSummary): string {
    return project.name.trim().charAt(0).toUpperCase() || '·';
  }

  /** Volta ao automático quando ele já dá o que a pessoa pediu; senão fixa aberta ou recolhida. */
  protected toggle(): void {
    const collapse = !this.collapsed();
    const mode: SidebarMode = collapse === this.narrow() ? 'auto' : collapse ? 'recolhida' : 'aberta';
    this.mode.set(mode);
    localStorage.setItem(MODE_KEY, mode);
  }

  protected isOpen(project: ProjectSummary): boolean {
    return this.ws.openProject()?.id === project.id;
  }

  /** Aberto agora, esperando você em alguma etapa, todo aprovado ou parado. */
  protected dot(project: ProjectSummary): string {
    if (this.isOpen(project)) return 'atual';
    if (project.stages.some((s) => needsYou(s.status))) return 'esperando';
    return project.stages.every((s) => s.status === 'aprovada') ? 'feito' : '';
  }

  protected stageLabel(project: ProjectSummary): string {
    const stage = currentStage(project.stages);
    if (!stage) return '';
    return needsYou(stage.status) ? statusLabel[stage.status] : stage.label;
  }
}

function readMode(): SidebarMode {
  const saved = localStorage.getItem(MODE_KEY);
  return saved === 'aberta' || saved === 'recolhida' ? saved : 'auto';
}
