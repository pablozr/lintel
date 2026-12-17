import { Component, computed, inject, signal } from '@angular/core';
import { LINTEL_API } from './core/api';
import { icons } from './core/icons';
import { Appearance } from './core/appearance';
import { Workspace } from './core/workspace';
import { ProjectView } from './project/project-view';
import { SettingsView } from './settings/settings-view';
import { Palette } from './shell/palette';
import { Shader } from './shell/shader';
import { Sidebar } from './shell/sidebar';

const GIT_DOWNLOAD = 'https://git-scm.com/download/win';

@Component({
  selector: 'app-root',
  imports: [Sidebar, ProjectView, SettingsView, Palette, Shader],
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
          <header class="barra arrastar" [class.limpa]="!title()">{{ title() }}</header>
          @switch (ws.view().kind) {
            @case ('configuracoes') {
              <app-settings-view />
            }
            @default {
              <div class="inicio" data-testid="home">
                @if (look.settings().materials) {
                  <app-shader [scale]="1.1" />
                }
                <div class="luz" aria-hidden="true"></div>
                <span class="tag">REUNIÃO → ATA → REQUISITOS → ARQUITETURA → ROADMAP</span>
                <section class="copy">
                    <h1>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="3" y="5" width="18" height="3.2" rx="1" />
                        <rect x="5.5" y="9.5" width="3" height="10" rx="1" />
                        <rect x="15.5" y="9.5" width="3" height="10" rx="1" />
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
              </div>
            }
          }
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
      position: relative;
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      background: var(--surface);
    }
    .barra {
      height: 44px;
      flex: none;
      display: flex;
      align-items: center;
      padding: 0 var(--controles) 0 20px;
      border-bottom: 1px solid var(--hair);
      font: var(--font-ui);
    }
    /* No início a barra só segura o arrasto: fica por cima da luz de cena, sem faixa. */
    .barra.limpa {
      position: absolute;
      inset: 0 0 auto;
      z-index: 1;
      border-bottom-color: transparent;
    }
    .coluna:has(.inicio) {
      background: var(--canvas);
    }
    .inicio {
      position: relative;
      isolation: isolate;
      flex: 1;
      min-height: 0;
      display: flex;
      align-items: flex-end;
      padding: 0 56px 56px;
      overflow: hidden;
    }
    .inicio app-shader {
      z-index: -2;
    }
    /* Película do canvas embaixo à esquerda: segura o texto sobre o shader. Sem materiais, sobra a luz. */
    .luz {
      position: absolute;
      inset: 0;
      z-index: -1;
      background:
        linear-gradient(to top, var(--canvas) 0%, transparent 55%),
        radial-gradient(120% 90% at 0% 100%, var(--canvas) 10%, transparent 60%),
        radial-gradient(130% 110% at 30% 20%, transparent 55%, var(--vig) 100%);
      pointer-events: none;
    }
    .tag {
      position: absolute;
      top: 60px;
      right: 56px;
      font: 500 11px/14px var(--font-mono);
      letter-spacing: 0.04em;
      color: var(--text-subtle);
      /* Por cima do campo em ASCII: um recorte do canvas deixa o rótulo legível. */
      padding: 2px 6px;
      border-radius: var(--radius-sm);
      background: var(--canvas);
    }
    .copy h1 {
      display: flex;
      align-items: center;
      gap: 16px;
      margin: 0;
      font-size: 104px;
      line-height: 1;
      font-weight: 600;
      letter-spacing: -0.055em;
    }
    .copy h1 svg {
      width: 72px;
      height: 72px;
      fill: var(--accent-ink);
    }
    .copy p {
      max-width: 440px;
      margin: var(--space-4) 0 0;
      font-size: 16px;
      line-height: 24px;
      color: var(--text-muted);
    }
    .acoes {
      display: flex;
      gap: var(--space-2);
      margin-top: var(--space-8);
    }
    .acoes kbd {
      margin-left: var(--space-1);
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
      border-radius: var(--radius-md);
      background: var(--surface);
      box-shadow: var(--shadow-float);
      font: var(--font-ui);
      animation: surgir 160ms ease-out;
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
  protected readonly icons = icons;
  protected readonly gitDownload = GIT_DOWNLOAD;
  protected readonly version = signal('');
  protected readonly gitMissing = signal(false);
  protected readonly title = computed(() => {
    const kind = this.ws.view().kind;
    return kind === 'configuracoes' ? 'Configurações' : '';
  });

  constructor() {
    void this.api.app.version().then((v) => this.version.set(v));
    void this.api.app.prerequisites().then((p) => this.gitMissing.set(p.git === null));
    void this.ws.load();
  }
}
