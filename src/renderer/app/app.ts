import { Component, computed, inject, signal } from '@angular/core';
import { type LineDraft, STAGES } from '../../shared/contracts';
import { LINTEL_API } from './core/api';
import { groupProjects, standing } from './core/format';
import { icons, lintelMark } from './core/icons';
import { stillLast } from './core/last-click';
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
import { StageRing } from './shell/stage-ring';
import { StageTrack } from './shell/stage-track';
import { LineDrafts } from './meetings/line-drafts';
import { MeetingNav } from './meetings/meeting-nav';
import { MiniBridge } from './meetings/mini-bridge';

const GIT_DOWNLOAD = 'https://git-scm.com/download/win';

@Component({
  selector: 'app-root',
  imports: [Sidebar, ProjectView, SettingsView, FirstStepsView, Palette, Shader, ConfirmDialog, StageRing, StageTrack],
  host: { '(window:focus)': 'checkGitAgain()' },
  template: `
    @if (gitMissing()) {
      <div class="aviso" role="alert" data-testid="git-missing">
        <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.alert" /></svg>
        O git não foi encontrado. O Lintel usa o git para guardar as versões de cada projeto.
        <a [href]="gitDownload" target="_blank" rel="noopener">Instalar o Git for Windows</a>
      </div>
    }
    @if (unsavedLine(); as found) {
      <div class="aviso" role="status" data-testid="draft-notice">
        <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.pencil" /></svg>
        <span>Uma correção de transcrição em “{{ found.project.name }}” não foi salva antes de o Lintel fechar.</span>
        <button class="btn" data-testid="draft-open" (click)="openDraft(found.draft)">Ver a correção</button>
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
                        Novo projeto
                      </button>
                      <button class="btn" (click)="ws.paletteOpen.set(true)">
                        <svg viewBox="0 0 24 24"><path [attr.d]="icons.search" /></svg>
                        Buscar<kbd>Ctrl K</kbd>
                      </button>
                    </div>
                  </section>
                  <div class="abaixo">
                    @if (recent().length) {
                      <section class="projetos" aria-label="Seus projetos" data-testid="home-projects">
                        @for (group of recentGroups(); track group.id) {
                          <div class="cabeca">
                            <h2>{{ group.label }}</h2>
                            @if ($first) {
                              <div class="etapas" aria-hidden="true">
                                @for (stage of stageNames; track stage) {
                                  <span>{{ stage }}</span>
                                }
                              </div>
                            }
                          </div>
                          <div class="painel">
                            @for (project of group.projects; track project.id) {
                              @let at = standing(project.stages);
                              <button class="linha" [title]="project.dir" (click)="ws.open(project.id)">
                                <app-stage-ring [project]="project" />
                                <span class="quem">
                                  <b>{{ project.name }}</b>
                                  <span class="frase">{{ at.phrase }}</span>
                                </span>
                                <app-stage-track [stages]="project.stages" />
                                @if (at.action) {
                                  <span class="btn" aria-hidden="true">{{ at.action }}</span>
                                }
                              </button>
                            }
                          </div>
                        }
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
    /* Abertura e listas na mesma coluna, no meio da janela. */
    .abertura {
      position: relative;
      isolation: isolate;
      flex: 1 0 auto;
      min-height: 280px;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      padding: 32px max(40px, calc((100% - 960px) / 2)) 48px;
      overflow: hidden;
    }
    /* Atrás da frase a paisagem fica a 12% e só cresce depois dela: o texto se lê em qualquer largura e zoom. */
    .abertura app-shader {
      --fim: calc(max(40px, (100% - 960px) / 2) + 450px);
      z-index: -1;
      mask-image: linear-gradient(90deg, rgb(0 0 0 / 0.12) var(--fim), #000 calc(var(--fim) + 220px));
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
      gap: 10px;
      margin-top: 26px;
    }
    .acoes kbd {
      margin-left: var(--space-1);
    }
    /* Com projetos, a marca cede o lugar ao trabalho. */
    .com-projetos .abertura {
      flex: none;
      min-height: clamp(200px, 25vh, 280px);
      padding-block: 24px 28px;
    }
    .com-projetos .acoes {
      margin-top: 18px;
    }
    /* A água se dissolve antes da lista, em vez de acabar num corte reto. */
    .com-projetos app-shader {
      mask-image: linear-gradient(#000 60%, transparent), linear-gradient(90deg, rgb(0 0 0 / 0.12) var(--fim), #000 calc(var(--fim) + 220px));
      mask-composite: intersect;
    }
    .com-projetos h1 {
      gap: 14px;
      font-size: 44px;
    }
    .com-projetos h1 svg {
      width: 32px;
      height: 32px;
      margin-left: -3px;
    }
    .com-projetos .abertura p {
      margin-top: var(--space-3);
      font-size: 15px;
    }
    .abaixo {
      flex: none;
      display: grid;
      gap: var(--space-8);
      width: 100%;
      max-width: 1040px;
      margin: 0 auto;
      padding: 0 40px 64px;
    }
    /* Sem lista nem primeiros passos, a paisagem vai até o fim da janela. */
    .inicio:not(.com-projetos) .abaixo {
      display: none;
    }
    .projetos {
      container-type: inline-size;
      --colunas: 28px minmax(0, 1fr) minmax(0, 380px) 84px;
    }
    .cabeca {
      display: grid;
      grid-template-columns: var(--colunas);
      align-items: baseline;
      gap: var(--space-4);
      margin: 28px 0 10px;
      padding: 0 17px;
    }
    .cabeca:first-child {
      margin-top: 0;
    }
    .projetos h2 {
      grid-column: 1 / 3;
      margin: 0 0 0 -17px;
      font: 600 15px/22px var(--font-sans);
    }
    .etapas {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      font: var(--font-caption);
      color: var(--text-muted);
      text-align: center;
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
      grid-template-columns: var(--colunas);
      align-items: center;
      gap: var(--space-4);
      width: 100%;
      min-height: 64px;
      padding: 10px var(--space-4);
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
      outline-offset: -3px;
      border-radius: 9px;
    }
    .linha:hover {
      --text-subtle: var(--text-muted);
      background: var(--hover);
    }
    .quem {
      display: grid;
      gap: 1px;
    }
    /* Nome longo quebra em duas linhas antes de ser cortado. */
    .linha b {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow: hidden;
      overflow-wrap: anywhere;
      font: 600 14.5px/20px var(--font-sans);
      color: var(--text);
    }
    /* Parece um botão, mas quem clica é a linha inteira. */
    .linha .btn {
      justify-self: end;
    }
    /* Sem largura para os nomes das etapas, ficam os sinais; com menos ainda, só a frase. */
    @container (max-width: 800px) {
      .projetos > * {
        --colunas: 28px minmax(0, 1fr) 160px 84px;
      }
      .etapas {
        display: none;
      }
    }
    @container (max-width: 560px) {
      .projetos > * {
        --colunas: 28px minmax(0, 1fr) auto;
      }
      app-stage-track {
        display: none;
      }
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
  private readonly nav = inject(MeetingNav);
  private readonly drafts = inject(LineDrafts);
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
  protected readonly recentGroups = computed(() => {
    let room = 6;
    return groupProjects(this.ws.active())
      .map((group) => {
        const projects = group.projects.slice(0, room);
        room -= projects.length;
        return { ...group, projects };
      })
      .filter((group) => group.projects.length);
  });
  protected readonly recent = computed(() => this.recentGroups().flatMap((group) => group.projects));
  /** Some quando a reunião dela abre: daí em diante quem mostra é a transcrição. */
  protected readonly unsavedLine = computed(() => {
    const reading = this.nav.reading();
    for (const draft of this.drafts.recovered()) {
      const project = this.ws.projects().find((p) => p.id === draft.projectId);
      if (project && (reading?.projectId !== draft.projectId || reading.meetingId !== draft.meetingId)) return { draft, project };
    }
    return null;
  });
  protected readonly standing = standing;
  protected readonly stageNames = STAGES.map((stage) => (stage.id === 'roadmap' ? 'Roadmap' : stage.label));

  constructor() {
    inject(MiniBridge);
    void this.api.app.version().then((v) => this.version.set(v));
    void this.checkGit();
    void this.ws.load().then(() => this.steps.load());
    void this.drafts.load();
  }

  protected openDraft({ projectId, meetingId }: LineDraft): void {
    this.nav.leaving(projectId, meetingId, () => {
      const opening = this.ws.open(projectId, 'reunioes');
      const stayed = stillLast();
      void opening.then(() => stayed() && this.nav.open(projectId, meetingId));
    });
  }

  /** A pessoa volta do instalador do Git: a faixa some sem reabrir o app. */
  protected checkGitAgain(): void {
    if (this.gitMissing()) void this.checkGit();
  }

  private async checkGit(): Promise<void> {
    this.gitMissing.set((await this.api.app.prerequisites()).git === null);
  }
}
