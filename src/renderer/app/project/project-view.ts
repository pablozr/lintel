import { Component, computed, effect, type ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import type { StageVersion } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { currentStage, dotClass, formatDate, statusLabel } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import { MeetingsPanel } from '../meetings/meetings-panel';
import { StageChat } from './stage-chat';

/** Projeto aberto: trilho das etapas na barra de título e a etapa escolhida com as versões dela. */
@Component({
  selector: 'app-project-view',
  imports: [StageChat, MeetingsPanel],
  template: `
    @if (project(); as p) {
      <header class="barra">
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
          <h1 class="titulo" [title]="p.dir">{{ p.name }}</h1>
        }
        <nav class="trilho" aria-label="Etapas">
          @for (stage of p.stages; track stage.id; let first = $first) {
            @if (!first) {
              <span class="liga"></span>
            }
            <button
              class="passo"
              [title]="stage.label + ': ' + statusLabel[stage.status]"
              [attr.aria-label]="stage.label"
              (click)="ws.open(p.id, stage.id)"
            >
              <span class="dot" [class]="dotClass(stage, p.stages)"></span>
            </button>
          }
        </nav>
        <span class="caption">{{ current()?.label }} {{ currentIndex() }}/{{ p.stages.length }}</span>
        <span class="espaco"></span>
        @if (!p.archived) {
          <button class="btn btn-ghost" (click)="renaming.set(true)">Renomear</button>
          <button class="btn btn-ghost" (click)="archive()">Arquivar</button>
        } @else {
          <span class="caption">Arquivado</span>
        }
      </header>

      @if (stage(); as s) {
        <app-stage-chat [projectId]="p.id" [stage]="s.id" (finished)="loadVersions()">
          <header class="cabeca">
            <p class="label">{{ s.label }} · {{ statusLabel[s.status] }}</p>
            <h2 class="doc-title">{{ s.label }}</h2>
            <p class="texto">
              Os arquivos desta etapa ficam em <span class="mono">{{ p.dir }}\\{{ s.id }}</span>.
            </p>
          </header>

          @if (s.id === 'reunioes') {
            <app-meetings-panel [projectId]="p.id" />
          }

          <details class="versoes">
            <summary class="label">
              <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.history" /></svg>
              Versões ({{ versions().length }})
            </summary>
            @for (version of versions(); track version.hash; let first = $first) {
              <div class="versao" data-testid="stage-version">
                <span class="mono hash">{{ version.hash.slice(0, 7) }}</span>
                <span class="msg">{{ version.message }}</span>
                <span class="caption">{{ formatDate(version.date) }}</span>
                @if (first) {
                  <span class="caption versao-atual">atual</span>
                } @else {
                  <button class="btn" [disabled]="busy()" (click)="restore(version)">Voltar para esta versão</button>
                }
              </div>
            } @empty {
              <p class="caption">Nenhuma versão ainda.</p>
            }
          </details>
        </app-stage-chat>
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
      min-height: 0;
      background: var(--surface);
    }
    .barra {
      height: 44px;
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: 0 var(--space-4);
      border-bottom: 1px solid var(--border);
    }
    .titulo {
      margin: 0;
      font: var(--font-ui);
      font-weight: 600;
      max-width: 280px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .titulo-input {
      width: 280px;
      height: 28px;
    }
    .trilho {
      display: flex;
      align-items: center;
      flex: none;
    }
    .liga {
      width: 10px;
      height: 1px;
      background: var(--border-strong);
    }
    .passo {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      padding: 0;
      border: 0;
      background: transparent;
      cursor: pointer;
    }
    .espaco {
      flex: 1;
    }
    .doc-title {
      margin: var(--space-2) 0 var(--space-2);
      font-size: 20px;
      line-height: 26px;
      font-weight: 600;
      letter-spacing: -0.02em;
    }
    .texto {
      margin: 0;
      color: var(--text-muted);
    }
    .versoes .label {
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-bottom: var(--space-2);
    }
    .versao {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-height: 40px;
      border-top: 1px solid var(--border);
    }
    .hash {
      color: var(--text-subtle);
    }
    .msg {
      flex: 1;
      font: var(--font-ui);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .versao-atual {
      width: 160px;
      text-align: right;
    }
  `,
})
export class ProjectView {
  private readonly api = inject(LINTEL_API);
  protected readonly ws = inject(Workspace);
  protected readonly icons = icons;
  protected readonly statusLabel = statusLabel;
  protected readonly dotClass = dotClass;
  protected readonly formatDate = formatDate;

  protected readonly renaming = signal(false);
  protected readonly busy = signal(false);
  protected readonly versions = signal<StageVersion[]>([]);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  protected readonly project = this.ws.openProject;
  protected readonly stage = computed(() => {
    const view = this.ws.view();
    return view.kind === 'projeto' ? this.project()?.stages.find((s) => s.id === view.stage) : undefined;
  });
  /** Muda só quando troca o projeto ou a etapa, não quando o projeto é renomeado. */
  private readonly stageKey = computed(() => `${this.project()?.id}/${this.stage()?.id}`);
  protected readonly current = computed(() => currentStage(this.project()?.stages ?? []));
  protected readonly currentIndex = computed(() => {
    const stages = this.project()?.stages ?? [];
    return stages.findIndex((s) => s.id === this.current()?.id) + 1;
  });

  constructor() {
    effect(() => this.nameInput()?.nativeElement.select());
    effect(() => {
      this.stageKey();
      this.versions.set([]);
      untracked(() => this.loadVersions());
    });
  }

  protected loadVersions(): void {
    const project = this.project();
    const stage = this.stage();
    if (project && stage)
      void this.ws.run(async () => this.versions.set(await this.api.projects.history(project.id, stage.id)));
  }

  protected async saveName(name: string): Promise<void> {
    const project = this.project();
    if (project && (await this.ws.rename(project.id, name))) this.renaming.set(false);
  }

  protected async archive(): Promise<void> {
    const project = this.project();
    if (project && confirm(`Arquivar "${project.name}"? A pasta e o histórico continuam no disco.`))
      await this.ws.archive(project.id);
  }

  protected async restore(version: StageVersion): Promise<void> {
    const project = this.project();
    const stage = this.stage();
    if (!project || !stage) return;
    this.busy.set(true);
    await this.ws.run(async () =>
      this.versions.set(await this.api.projects.restore(project.id, stage.id, version.hash)),
    );
    this.busy.set(false);
  }
}
