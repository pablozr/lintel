import { Component, computed, inject, signal } from '@angular/core';
import type { ProjectSummary } from '../../shared/contracts';
import { LINTEL_API } from './core/api';
import { currentStage, dotClass, needsYou, statusLabel } from './core/format';
import { icons, lintelMark } from './core/icons';
import { Appearance } from './core/appearance';
import { FirstSteps } from './core/first-steps';
import { Workspace } from './core/workspace';
import { ProjectView } from './project/project-view';
import { SettingsView } from './settings/settings-view';
import { ConfirmDialog } from './shell/confirm-dialog';
import { FirstStepsView } from './shell/first-steps';
import { Palette } from './shell/palette';
import { Shader } from './shell/shader';
import { Sidebar } from './shell/sidebar';
import { MiniBridge } from './meetings/mini-bridge';

const GIT_DOWNLOAD = 'https://git-scm.com/download/win';

@Component({
  selector: 'app-root',
  imports: [Sidebar, ProjectView, SettingsView, FirstStepsView, Palette, Shader, ConfirmDialog],
  host: { '(window:focus)': 'checkGitAgain()' },
  template: `
    @if (gitMissing()) {
      <div class="aviso" role="alert" data-testid="git-missing">
        <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.alert" /></svg>
        O git não foi encontrado. O Lintel usa o git para guardar as versões de cada projeto.
        <a [href]="gitDownload" target="_blank" rel="noopener">Instalar o Git for Windows</a>
      </div>
    }
    <div class="janela">
      <app-sidebar [version]="version()" />
      @if (ws.view().kind === 'projeto') {
        <app-project-view />
      } @else {
        <main class="coluna">
          <header class="barra-app barra arrastar">{{ title() }}</header>
          <div class="quadro encaixe">
            @switch (ws.view().kind) {
              @case ('configuracoes') {
                <app-settings-view />
              }
              @default {
                <div class="inicio" [class.com-projetos]="recent().length || steps.visible()" data-testid="home">
                  <section class="abertura">
                    @if (look.settings().materials) {
                      <app-shader />
                    }
                    <h1>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path [attr.d]="lintelMark" />
                      </svg>
                      Lintel
                    </h1>
                    <p>Da reunião ao roadmap, com você aprovando cada passo.</p>
                    <div class="acoes">
                      <button class="btn btn-primary" data-testid="home-new-project" (click)="ws.createFromFolder()">
                        <svg viewBox="0 0 24 24"><path [attr.d]="icons.plus" /></svg>
                        Criar projeto
                      </button>
                      <button class="btn btn-ghost" (click)="ws.paletteOpen.set(true)">
                        <svg viewBox="0 0 24 24"><path [attr.d]="icons.search" /></svg>
                        Buscar<kbd>Ctrl K</kbd>
                      </button>
                    </div>
                  </section>
                  <div class="abaixo">
                    @if (recent().length) {
                      <section class="projetos" aria-label="Seus projetos" data-testid="home-projects">
                        <header>
                          <h2>Continue de onde parou</h2>
                          @if (waiting(); as n) {
                            <span>{{ n === 1 ? '1 projeto espera você' : n + ' projetos esperam você' }}</span>
                          }
                        </header>
                        <div class="painel">
                          @for (project of recent(); track project.id) {
                            <button class="linha" [title]="project.dir" (click)="ws.open(project.id)">
                              <b>{{ project.name }}</b>
                              <span class="passos" aria-hidden="true">
                                @for (stage of project.stages; track stage.id) {
                                  <i [class]="dot(stage, project.stages)"></i>
                                }
                              </span>
                              <span class="etapa">{{ stageName(project) }}</span>
                              <span class="estado" [class.espera]="waits(project)">{{ stageState(project) }}</span>
                            </button>
                          }
                        </div>
                        @if (ws.active().length - recent().length; as others) {
                          <button class="btn btn-ghost outros" data-testid="home-others" (click)="ws.paletteOpen.set(true)">
                            {{ others === 1 ? 'Ver o outro projeto' : 'Ver os outros ' + others }}
                          </button>
                        }
                      </section>
                    }
                    @if (steps.visible()) {
                      <app-first-steps [gitMissing]="gitMissing()" />
                    }
                  </div>
                </div>
              }
            }
          </div>
        </main>
      }
    </div>
    @if (ws.error(); as error) {
      <div class="erro-flutuante" role="alert" data-testid="error-toast">
        <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.alert" /></svg>
        <span>{{ error }}</span>
        <button class="btn btn-ghost icone" title="Fechar" (click)="ws.error.set(null)">
          <svg viewBox="0 0 24 24"><path [attr.d]="icons.x" /></svg>
        </button>
      </div>
    }
    <app-palette />
    <app-confirm-dialog />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100vh;
    }
    .aviso {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      padding: var(--space-2) var(--space-4);
      font: var(--font-ui);
      color: var(--text);
      background: var(--surface);
      border-bottom: 1px solid var(--warning);
    }
    .aviso .icon {
      color: var(--warning);
    }
    .aviso a {
      color: var(--text);
    }
    .janela {
      flex: 1;
      display: flex;
      min-height: 0;
    }
    .coluna {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .barra {
      padding: 0 var(--controles) 0 20px;
      font: 500 13px/18px var(--font-sans);
      color: var(--text-muted);
    }
    .quadro {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      background: var(--canvas);
    }
    .inicio {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
    }
    .abertura {
      position: relative;
      isolation: isolate;
      flex: 1 0 auto;
      min-height: 280px;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      padding: 32px 56px 48px;
      overflow: hidden;
    }
    .abertura app-shader {
      z-index: -1;
    }
    h1 {
      display: flex;
      align-items: center;
      gap: 16px;
      margin: 0;
      font: 600 92px/1 var(--font-sans);
      letter-spacing: -0.055em;
    }
    h1 svg {
      width: 64px;
      height: 64px;
      /* O desenho começa em 2/24 do quadro: recua para a viga alinhar com o texto de baixo. */
      margin-left: -5px;
      fill: var(--accent-ink);
    }
    .abertura p {
      margin: var(--space-4) 0 0;
      font-size: 16px;
      line-height: 24px;
      color: var(--text-muted);
    }
    .acoes {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-top: var(--space-6);
    }
    .acoes kbd {
      margin-left: var(--space-1);
    }
    /* Com projetos, a marca cede o lugar ao trabalho. */
    .com-projetos .abertura {
      min-height: 220px;
      padding-bottom: var(--space-8);
    }
    /* A água se dissolve antes da lista, em vez de acabar num corte reto. */
    .com-projetos app-shader {
      mask-image: linear-gradient(#000 60%, transparent);
    }
    .com-projetos h1 {
      gap: 12px;
      font-size: 56px;
    }
    .com-projetos h1 svg {
      width: 40px;
      height: 40px;
      margin-left: -3px;
    }
    .com-projetos .abertura p {
      margin-top: var(--space-2);
      font: var(--font-body);
    }
    .com-projetos .acoes {
      margin-top: 20px;
    }
    .abaixo {
      flex: none;
      display: grid;
      gap: var(--space-8);
      width: 100%;
      max-width: 1016px;
      padding: 0 56px 40px;
    }
    .projetos header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      padding-bottom: var(--space-3);
      font: var(--font-caption);
      color: var(--text-muted);
    }
    .projetos h2 {
      margin: 0;
      font: 600 13px/18px var(--font-sans);
      color: var(--text);
    }
    .painel {
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--surface);
    }
    .outros {
      margin: var(--space-2) 0 0 -8px;
    }
    .linha {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 148px 108px 118px;
      align-items: center;
      gap: var(--space-4);
      width: 100%;
      height: 50px;
      padding: 0 var(--space-4);
      border: 0;
      border-top: 1px solid var(--hair);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      text-align: left;
      cursor: pointer;
      transition: background var(--motion-fast) var(--motion-easing);
    }
    .linha:first-child {
      border-top: 0;
    }
    .linha:focus-visible {
      outline-offset: -2px;
      border-radius: 9px;
    }
    .linha:hover {
      --text-subtle: var(--text-muted);
      background: var(--hover);
    }
    .linha b {
      overflow: hidden;
      font: 500 14px/20px var(--font-sans);
      color: var(--text);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .passos {
      display: flex;
      gap: 3px;
    }
    .passos i {
      flex: 1;
      height: 4px;
      border-radius: 2px;
      background: var(--selected);
    }
    .passos i.feito {
      background: var(--text-subtle);
    }
    .passos i.atual {
      background: var(--accent);
    }
    .passos i.esperando {
      background: var(--warning);
    }
    .estado {
      text-align: right;
      color: var(--text-subtle);
    }
    .estado.espera {
      color: var(--warning);
    }
    /* Erro de qualquer tela (criar projeto pela sidebar ou pela paleta não tem onde mostrar). */
    .erro-flutuante {
      position: fixed;
      left: 50%;
      bottom: var(--space-6);
      z-index: 40;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: var(--space-2);
      max-width: min(560px, calc(100vw - 48px));
      padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--raised);
      box-shadow: var(--shadow-float);
      font: var(--font-ui);
      animation: surgir var(--motion-base) var(--motion-easing);
    }
    .erro-flutuante > .icon {
      flex: none;
      color: var(--danger);
    }
  `,
})
export class App {
  private readonly api = inject(LINTEL_API);
  protected readonly ws = inject(Workspace);
  protected readonly look = inject(Appearance);
  protected readonly steps = inject(FirstSteps);
  protected readonly icons = icons;
  protected readonly lintelMark = lintelMark;
  protected readonly gitDownload = GIT_DOWNLOAD;
  protected readonly version = signal('');
  protected readonly gitMissing = signal(false);
  protected readonly title = computed(() => {
    const kind = this.ws.view().kind;
    return kind === 'configuracoes' ? 'Configurações' : '';
  });
  /** Os projetos do início: quem espera você vem antes; dentro de cada grupo, a ordem da sidebar. */
  protected readonly recent = computed(() =>
    [...this.ws.active()].sort((a, b) => Number(this.waits(b)) - Number(this.waits(a))).slice(0, 6),
  );
  protected readonly waiting = computed(() => this.ws.active().filter((p) => this.waits(p)).length);
  protected readonly dot = dotClass;

  constructor() {
    inject(MiniBridge);
    void this.api.app.version().then((v) => this.version.set(v));
    void this.checkGit();
    void this.ws.load().then(() => this.steps.load());
  }

  /** A pessoa volta do instalador do Git: a faixa some sem reabrir o app. */
  protected checkGitAgain(): void {
    if (this.gitMissing()) void this.checkGit();
  }

  private async checkGit(): Promise<void> {
    this.gitMissing.set((await this.api.app.prerequisites()).git === null);
  }

  protected waits(project: ProjectSummary): boolean {
    return project.stages.some((s) => needsYou(s.status));
  }

  protected stageName(project: ProjectSummary): string {
    return currentStage(project.stages)?.label ?? '';
  }

  protected stageState(project: ProjectSummary): string {
    const stage = currentStage(project.stages);
    return stage ? statusLabel[stage.status] : '';
  }
}
