import { afterNextRender, Component, computed, effect, ElementRef, inject, Injector, input, signal } from '@angular/core';
import type { ProjectSummary } from '../../../shared/contracts';
import { needsYou, progressLabel } from '../core/format';
import { icons, lintelMark } from '../core/icons';
import { Viewport } from '../core/viewport';
import { Workspace } from '../core/workspace';
import { StageRing } from './stage-ring';

const MODE_KEY = 'lintel.sidebar.modo';
/** Abaixo disto a sidebar recolhe sozinha, para o documento e a conversa caberem lado a lado. */
const AUTO_COLLAPSE_BELOW = 1440;

/** Automática (segue a largura da janela), fixa aberta ou fixa recolhida. */
type SidebarMode = 'auto' | 'aberta' | 'recolhida';

/** Marca, busca, projetos separados pelo que pedem de você e o rodapé. Recolhe para 56px. */
@Component({
  selector: 'app-sidebar',
  imports: [StageRing],
  host: { '[class.recolhida]': 'collapsed()', '[attr.data-version]': 'version()' },
  template: `
    <div class="topo arrastar">
      <button class="inicio" title="Início" data-testid="go-home" (click)="ws.show({ kind: 'inicio' })">
        <svg class="marca" viewBox="0 0 24 24" aria-hidden="true">
          <path [attr.d]="lintelMark" />
        </svg>
        <span class="nome-app texto">Lintel</span>
      </button>
      <!-- Um botão só nos dois estados: recriado, ele perderia o foco de quem usa o teclado. -->
      <button
        [class]="collapsed() ? 'alternar item' : 'alternar btn btn-ghost icone'"
        data-testid="toggle-sidebar"
        [title]="toggleTitle()"
        [attr.aria-pressed]="collapsed()"
        (click)="toggle()"
      >
        <svg [class.icon]="collapsed()" viewBox="0 0 24 24"><path [attr.d]="icons.sidebar" /></svg>
      </button>
    </div>

    <div class="corpo">
      <button class="item busca" data-testid="open-palette" title="Buscar (Ctrl K)" (click)="ws.paletteOpen.set(true)">
        <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.search" /></svg>
        <span class="texto">Buscar</span>
        <kbd class="texto">Ctrl K</kbd>
      </button>
      <button class="item" title="Novo projeto" data-testid="new-project" (click)="ws.createFromFolder()">
        <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.plus" /></svg>
        <span class="texto">Novo projeto</span>
      </button>

      <nav class="lista" aria-label="Projetos">
        @for (group of groups(); track group.label) {
          <div class="grupo" role="group" [attr.aria-label]="group.label">
            <p class="secao">
              <span class="texto">{{ group.label }}</span><span class="texto conta">{{ group.projects.length }}</span>
            </p>
            @for (project of group.projects; track project.id) {
              <button
                class="projeto"
                [attr.data-project-id]="project.id"
                [class.ativo]="isOpen(project)"
                [attr.aria-current]="isOpen(project) ? 'page' : null"
                [title]="project.name + ' · ' + project.dir"
                (click)="ws.open(project.id)"
              >
                <app-stage-ring [project]="project" [open]="isOpen(project)" />
                <span class="texto dados">
                  <span class="nome">{{ project.name }}</span>
                  <span class="etapa">{{ progress(project) }}</span>
                </span>
              </button>
            }
          </div>
        } @empty {
          <p class="vazio texto">Seus projetos aparecem aqui, com a etapa em que cada um está.</p>
        }

        @if (ws.archived().length && !collapsed()) {
          <button class="secao arquivados" [attr.aria-expanded]="showArchived()" (click)="showArchived.set(!showArchived())">
            Arquivados
            <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.chevronDown" /></svg>
            <span class="conta">{{ ws.archived().length }}</span>
          </button>
          @if (showArchived()) {
            @for (project of ws.archived(); track project.id) {
              <button
                class="projeto"
                [attr.data-project-id]="project.id"
                [class.ativo]="isOpen(project)"
                [attr.aria-current]="isOpen(project) ? 'page' : null"
                [title]="project.dir"
                (click)="ws.open(project.id)"
              >
                <app-stage-ring [project]="project" />
                <span class="texto dados">
                  <span class="nome">{{ project.name }}</span>
                  <span class="etapa">{{ progress(project) }}</span>
                </span>
              </button>
            }
          }
        }
      </nav>

      <button
        class="item"
        [class.ativo]="ws.view().kind === 'configuracoes'"
        [attr.aria-current]="ws.view().kind === 'configuracoes' ? 'page' : null"
        title="Configurações"
        data-testid="open-settings"
        (click)="ws.show({ kind: 'configuracoes' })"
      >
        <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.settings" /></svg>
        <span class="texto">Configurações</span>
        <span class="texto versao" data-testid="app-version">{{ version() }}</span>
      </button>
    </div>
  `,
  styles: `
    /* Aberta e recolhida usam o mesmo desenho: os ícones e os anéis ficam na mesma coluna de 56px
       e só o texto aparece ou some. */
    :host {
      position: relative;
      display: flex;
      flex-direction: column;
      width: 264px;
      flex: none;
      overflow: hidden;
      background: var(--sidebar);
      transition: width var(--motion-base) var(--motion-easing);
    }
    :host(.recolhida) {
      width: 56px;
    }
    .texto {
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      transition: opacity var(--motion-fast) var(--motion-easing);
    }
    :host(.recolhida) .texto {
      opacity: 0;
    }
    button {
      flex: none;
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      text-align: left;
      cursor: pointer;
      transition:
        background var(--motion-fast) var(--motion-easing),
        color var(--motion-fast) var(--motion-easing);
    }
    /* Por dentro: por fora, a borda da lista cortava o anel de foco. */
    button:focus-visible {
      outline-offset: -2px;
    }
    .topo {
      height: 44px;
      flex: none;
      display: flex;
      align-items: center;
      padding: 0 var(--space-2);
    }
    .alternar {
      position: absolute;
      top: var(--space-2);
      right: var(--space-2);
    }
    /* Recolhida, ele é o primeiro ícone da coluna. */
    :host(.recolhida) .alternar {
      top: 48px;
      width: 40px;
    }
    .inicio {
      display: flex;
      align-items: center;
      gap: 10px;
      height: 32px;
      padding: 0 11px;
      overflow: hidden;
      color: var(--text);
    }
    :host(.recolhida) .inicio {
      width: 40px;
    }
    .marca {
      width: 18px;
      height: 18px;
      flex: none;
      fill: var(--accent-ink);
    }
    .nome-app {
      font: 600 14px/20px var(--font-sans);
      letter-spacing: -0.025em;
    }
    .corpo {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: var(--space-1) var(--space-2) var(--space-2);
    }
    :host(.recolhida) .corpo {
      padding-top: 40px;
    }
    .item {
      display: flex;
      align-items: center;
      gap: var(--space-4);
      height: 34px;
      padding: 0 var(--space-2) 0 12px;
      overflow: hidden;
    }
    .busca kbd,
    .versao {
      margin-left: auto;
    }
    .versao {
      font: 500 11px/16px var(--font-mono);
      color: var(--text-subtle);
    }
    .item:hover,
    .inicio:hover,
    .projeto:hover {
      --text-subtle: var(--text-muted);
      background: var(--hover);
      color: var(--text);
    }
    /* A lista some aos poucos nas pontas, em vez de acabar num corte reto. */
    .lista {
      flex: 1;
      min-height: 0;
      overflow: hidden auto;
      scrollbar-width: none;
      padding-bottom: var(--space-6);
      mask-image: linear-gradient(transparent, #000 var(--space-2), #000 calc(100% - var(--space-6)), transparent);
    }
    .secao {
      position: relative;
      display: flex;
      align-items: flex-end;
      gap: 6px;
      width: 100%;
      height: 40px;
      margin: 0;
      padding: 0 var(--space-2) 6px 12px;
      font: var(--font-caption);
      color: var(--text-subtle);
      transition: height var(--motion-base) var(--motion-easing);
    }
    /* Recolhida, o nome do grupo vira um filete. */
    :host(.recolhida) .secao {
      height: 17px;
    }
    .secao::after {
      content: '';
      position: absolute;
      inset: 8px 10px auto;
      height: 1px;
      background: var(--border);
      opacity: 0;
      transition: opacity var(--motion-fast) var(--motion-easing);
    }
    :host(.recolhida) .secao::after {
      opacity: 1;
    }
    .conta {
      margin-left: auto;
      font-variant-numeric: tabular-nums;
    }
    .arquivados:hover {
      color: var(--text);
    }
    .arquivados .icon {
      width: 14px;
      height: 14px;
      margin-bottom: 1px;
      transform: rotate(-90deg);
      transition: transform var(--motion-fast) var(--motion-easing);
    }
    .arquivados[aria-expanded='true'] .icon {
      transform: none;
    }
    .projeto {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      height: 44px;
      margin-bottom: 2px;
      padding: 0 var(--space-2) 0 6px;
      overflow: hidden;
    }
    .dados {
      flex: 1;
      display: grid;
    }
    .nome,
    .etapa {
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .nome {
      color: var(--text);
    }
    .etapa {
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    .ativo,
    .ativo:hover {
      --text-subtle: var(--text-muted);
      background: var(--selected);
      color: var(--text);
    }
    .vazio {
      margin: 0;
      padding: var(--space-4) 12px;
      font: var(--font-caption);
      color: var(--text-subtle);
      white-space: normal;
    }
    :host(.recolhida) .vazio {
      display: none;
    }
  `,
})
export class Sidebar {
  protected readonly ws = inject(Workspace);
  protected readonly icons = icons;
  protected readonly progress = progressLabel;
  protected readonly lintelMark = lintelMark;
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

  /** Quem espera você vem antes; dentro de cada grupo, a ordem de sempre. Um grupo só não precisa de nome próprio. */
  protected readonly groups = computed(() => {
    const waiting: ProjectSummary[] = [];
    const going: ProjectSummary[] = [];
    const done: ProjectSummary[] = [];
    for (const project of this.ws.active()) {
      if (project.stages.some((s) => needsYou(s.status))) waiting.push(project);
      else if (project.stages.every((s) => s.status === 'aprovada')) done.push(project);
      else going.push(project);
    }
    const groups = [
      { label: 'Esperando você', projects: waiting },
      { label: 'Em andamento', projects: going },
      { label: 'Tudo aprovado', projects: done },
    ].filter((group) => group.projects.length);
    return groups.length === 1 && !waiting.length ? [{ ...groups[0]!, label: 'Projetos' }] : groups;
  });

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const injector = inject(Injector);
    // O projeto que muda de grupo ganha um botão novo. O effect roda antes da troca e guarda quem tinha o foco.
    effect(() => {
      this.groups();
      this.ws.archived();
      const before = document.activeElement;
      const id = before instanceof HTMLElement && host.contains(before) ? before.dataset['projectId'] : undefined;
      if (!before || !id) return;
      const preventScroll = !before.matches(':focus-visible');
      afterNextRender(
        () => {
          if (before.isConnected) return;
          host.querySelector<HTMLElement>(`[data-project-id="${CSS.escape(id)}"]`)?.focus({ preventScroll });
        },
        { injector },
      );
    });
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
}

function readMode(): SidebarMode {
  const saved = localStorage.getItem(MODE_KEY);
  return saved === 'aberta' || saved === 'recolhida' ? saved : 'auto';
}
