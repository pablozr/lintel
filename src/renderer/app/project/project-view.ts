import { Component, computed, effect, type ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import type { StageSummary } from '../../../shared/contracts';
import { statusLabel } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import { MeetingNav } from '../meetings/meeting-nav';
import { clock, Recorder } from '../meetings/recorder';
import { ArtifactPanel } from './artifact-panel';
import { StageChat } from './stage-chat';

const PANEL_KEY = 'lintel.painel';

/** Projeto aberto: barra de título com o trilho, a conversa da etapa e o painel do artefato. */
@Component({
  selector: 'app-project-view',
  imports: [StageChat, ArtifactPanel],
  host: { '(document:pointerdown)': 'closeMenu($event)' },
  template: `
    @if (project(); as p) {
      <section class="centro">
        <header class="barra arrastar" [class.sem-painel]="!panelOpen()">
          @if (renaming()) {
            <input
              class="input titulo-input"
              data-testid="rename-input"
              [value]="p.name"
              (keydown.enter)="saveName($any($event.target).value)"
              (keydown.escape)="renaming.set(false)"
              (blur)="renaming.set(false)"
              #nameInput
            />
          } @else {
            <h1 class="titulo" [title]="p.dir" (dblclick)="startRename()">{{ p.name }}</h1>
          }
          <nav class="trilho" aria-label="Etapas">
            @for (stage of p.stages; track stage.id; let first = $first; let i = $index) {
              @if (!first) {
                <span class="liga" [class.feita]="p.stages[i - 1]?.status === 'aprovada'"></span>
              }
              <button
                class="passo"
                [attr.aria-label]="stage.label"
                [attr.aria-current]="stage.id === viewed()?.id ? 'step' : null"
                [title]="stage.label + ': ' + statusLabel[stage.status]"
                (click)="ws.open(p.id, stage.id)"
              >
                <span class="n" [class]="railClass(stage)"></span>
              </button>
            }
          </nav>
          @if (viewed(); as s) {
            <span class="etapa"><b>{{ s.label }}</b><span>{{ viewedIndex() }}/{{ p.stages.length }}</span></span>
          }
          <span class="espaco"></span>
          @if (recording()) {
            <button class="ao-vivo" data-testid="rec-titlebar" title="Voltar para a gravação" (click)="openRecording()">
              <span class="onda" aria-hidden="true">
                @for (bar of rec.wave(); track $index) {
                  <i [style.height.%]="25 + bar * 0.75"></i>
                }
              </span>
              {{ clock(rec.elapsed()) }}
            </button>
          }
          @if (p.archived) {
            <span class="caption">Arquivado</span>
          } @else {
            <div class="menu-host">
              <button
                class="btn btn-ghost icone"
                title="Mais ações"
                aria-label="Mais ações"
                [attr.aria-expanded]="menuOpen()"
                (click)="menuOpen.set(!menuOpen())"
              >
                <svg viewBox="0 0 24 24"><path [attr.d]="icons.more" /></svg>
              </button>
              @if (menuOpen()) {
                <div class="menu" role="menu">
                  <button role="menuitem" (click)="startRename()">Renomear</button>
                  <button role="menuitem" (click)="archive()">Arquivar</button>
                </div>
              }
            </div>
          }
          <button
            class="btn btn-ghost icone"
            data-testid="toggle-panel"
            [title]="panelOpen() ? 'Fechar o painel' : 'Abrir o painel'"
            [attr.aria-pressed]="panelOpen()"
            (click)="togglePanel()"
          >
            <svg viewBox="0 0 24 24"><path [attr.d]="icons.panel" /></svg>
          </button>
        </header>

        @if (viewed(); as s) {
          <app-stage-chat [projectId]="p.id" [stage]="s.id" [stageLabel]="s.label" (finished)="revision.set(revision() + 1)" />
        }
      </section>

      @if (panelOpen() && viewed(); as s) {
        <app-artifact-panel class="painel" [projectId]="p.id" [stages]="p.stages" [viewed]="s.id" [revision]="revision()" />
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex: 1;
      min-width: 0;
      min-height: 0;
    }
    .centro {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
      background: var(--surface);
    }
    .barra {
      height: 44px;
      flex: none;
      display: flex;
      align-items: center;
      gap: var(--space-4);
      padding: 0 var(--space-3) 0 20px;
      border-bottom: 1px solid var(--hair);
    }
    .barra.sem-painel {
      padding-right: calc(var(--controles) + var(--space-2));
    }
    .titulo {
      margin: 0;
      font: var(--font-ui);
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .titulo-input {
      width: 240px;
      height: 28px;
    }
    .trilho {
      display: flex;
      align-items: center;
      flex: none;
    }
    .passo {
      display: grid;
      place-items: center;
      width: 17px;
      height: 17px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      cursor: pointer;
    }
    .n {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      box-shadow: inset 0 0 0 1.5px var(--border-strong);
    }
    .n.feito {
      background: var(--text-subtle);
      box-shadow: none;
    }
    .n.esperando {
      box-shadow: inset 0 0 0 1.5px var(--warning);
    }
    .n.vista {
      width: 9px;
      height: 9px;
      background: var(--accent);
      box-shadow: 0 0 0 4px var(--accent-subtle);
    }
    /* 22px entre os pontos, como na prévia: o botão de 17px já soma 5px de cada lado. */
    .liga {
      width: 12px;
      height: 1px;
      background: var(--border-strong);
      opacity: 0.45;
    }
    .liga.feita {
      background: var(--text-subtle);
      opacity: 0.8;
    }
    .etapa {
      display: flex;
      align-items: baseline;
      gap: 6px;
      white-space: nowrap;
    }
    .etapa b {
      font: var(--font-caption);
      color: var(--accent-ink);
    }
    .etapa span {
      font: 500 11px/14px var(--font-mono);
      color: var(--text-subtle);
    }
    .espaco {
      flex: 1;
    }
    .ao-vivo {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      height: 28px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--danger);
      font: 500 12px/16px var(--font-mono);
      font-variant-numeric: tabular-nums;
      cursor: pointer;
    }
    .ao-vivo:hover {
      background: var(--hover);
    }
    .onda {
      display: flex;
      align-items: center;
      gap: 2px;
      height: 14px;
    }
    .onda i {
      width: 2px;
      border-radius: 1px;
      background: var(--danger);
      transition: height var(--motion-fast) linear;
    }
    .icone {
      width: 28px;
      justify-content: center;
      padding: 0;
    }
    .menu-host {
      position: relative;
    }
    .menu {
      position: absolute;
      right: 0;
      top: 32px;
      z-index: 10;
      min-width: 160px;
      padding: var(--space-1);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--surface);
      box-shadow: 0 8px 24px -12px rgb(0 0 0 / 0.3);
    }
    .menu button {
      display: block;
      width: 100%;
      height: 30px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      font: var(--font-ui);
      text-align: left;
      cursor: pointer;
    }
    .menu button:hover {
      background: var(--hover);
    }
    .painel {
      width: clamp(372px, 32vw, 560px);
      flex: none;
    }
  `,
})
export class ProjectView {
  protected readonly ws = inject(Workspace);
  protected readonly rec = inject(Recorder);
  private readonly nav = inject(MeetingNav);
  protected readonly icons = icons;
  protected readonly statusLabel = statusLabel;
  protected readonly clock = clock;

  protected readonly renaming = signal(false);
  protected readonly menuOpen = signal(false);
  protected readonly panelOpen = signal(localStorage.getItem(PANEL_KEY) !== 'fechado');
  /** Sobe quando uma execução termina, para o painel reler a etapa. */
  protected readonly revision = signal(0);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  protected readonly project = this.ws.openProject;
  protected readonly viewed = computed(() => {
    const view = this.ws.view();
    return view.kind === 'projeto' ? this.project()?.stages.find((s) => s.id === view.stage) : undefined;
  });
  protected readonly viewedIndex = computed(() => {
    const stages = this.project()?.stages ?? [];
    return stages.findIndex((s) => s.id === this.viewed()?.id) + 1;
  });
  protected readonly recording = computed(() => this.rec.state() === 'gravando' || this.rec.state() === 'parando');

  constructor() {
    effect(() => this.nameInput()?.nativeElement.select());
    // Pediram um trecho de reunião: o painel fechado abre para mostrar a transcrição.
    effect(() => {
      if (this.nav.reading() && !untracked(this.panelOpen)) untracked(() => this.togglePanel());
    });
  }

  /** A vista agora, feita, esperando você ou ainda por fazer. */
  protected railClass(stage: StageSummary): string {
    if (stage.id === this.viewed()?.id) return 'vista';
    if (stage.status === 'aprovada') return 'feito';
    return stage.status === 'esperando-voce' ? 'esperando' : '';
  }

  protected togglePanel(): void {
    const open = !this.panelOpen();
    this.panelOpen.set(open);
    localStorage.setItem(PANEL_KEY, open ? 'aberto' : 'fechado');
  }

  protected openRecording(): void {
    const id = this.rec.projectId();
    if (!id) return;
    if (!this.panelOpen()) this.togglePanel();
    void this.ws.open(id, 'reunioes');
  }

  protected closeMenu(event: Event): void {
    if (this.menuOpen() && !(event.target as Element).closest('.menu-host')) this.menuOpen.set(false);
  }

  protected startRename(): void {
    this.menuOpen.set(false);
    if (!this.project()?.archived) this.renaming.set(true);
  }

  protected async saveName(name: string): Promise<void> {
    const project = this.project();
    if (project && (await this.ws.rename(project.id, name))) this.renaming.set(false);
  }

  protected async archive(): Promise<void> {
    this.menuOpen.set(false);
    const project = this.project();
    if (project && confirm(`Arquivar "${project.name}"? A pasta e o histórico continuam no disco.`))
      await this.ws.archive(project.id);
  }
}
