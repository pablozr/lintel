import { Component, computed, inject, signal } from '@angular/core';
import { LINTEL_API } from './core/api';
import { icons } from './core/icons';
import { Workspace } from './core/workspace';
import { NewProject } from './project/new-project';
import { ProjectView } from './project/project-view';
import { SettingsView } from './settings/settings-view';
import { Palette } from './shell/palette';
import { Sidebar } from './shell/sidebar';

const GIT_DOWNLOAD = 'https://git-scm.com/download/win';

@Component({
  selector: 'app-root',
  imports: [Sidebar, ProjectView, NewProject, SettingsView, Palette],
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
          <header class="barra arrastar">{{ title() }}</header>
          @switch (ws.view().kind) {
            @case ('novo') {
              <app-new-project />
            }
            @case ('configuracoes') {
              <app-settings-view />
            }
            @default {
              <div class="inicio">
                <h1 class="wordmark">Lintel</h1>
                <p class="tagline">Da reunião ao roadmap, com você aprovando cada passo.</p>
                <button class="btn btn-primary" (click)="ws.show({ kind: 'novo' })">Criar projeto</button>
                @if (ws.error(); as error) {
                  <p class="erro">{{ error }}</p>
                }
              </div>
            }
          }
        </main>
      }
    </div>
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
    .inicio {
      flex: 1;
      display: grid;
      place-content: center;
      justify-items: center;
      gap: var(--space-3);
      text-align: center;
    }
    .wordmark {
      margin: 0;
      font-size: 92px;
      line-height: 1;
      font-weight: 600;
      letter-spacing: -0.055em;
    }
    .tagline {
      margin: 0 0 var(--space-3);
      color: var(--text-muted);
    }
  `,
})
export class App {
  private readonly api = inject(LINTEL_API);
  protected readonly ws = inject(Workspace);
  protected readonly icons = icons;
  protected readonly gitDownload = GIT_DOWNLOAD;
  protected readonly version = signal('');
  protected readonly gitMissing = signal(false);
  protected readonly title = computed(() => {
    const kind = this.ws.view().kind;
    return kind === 'novo' ? 'Novo projeto' : kind === 'configuracoes' ? 'Configurações' : '';
  });

  constructor() {
    void this.api.app.version().then((v) => this.version.set(v));
    void this.api.app.prerequisites().then((p) => this.gitMissing.set(p.git === null));
    void this.ws.load();
  }
}
