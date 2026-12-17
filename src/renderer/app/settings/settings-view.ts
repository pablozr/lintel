import { Component, inject, signal } from '@angular/core';
import { LINTEL_API } from '../core/api';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';

@Component({
  selector: 'app-settings-view',
  template: `
    <section class="corpo">
      <p class="label">Configurações</p>
      <h2 class="doc-title">Projetos</h2>

      <div class="linha">
        <div class="info">
          <span class="ui">Pasta-raiz padrão</span>
          <span class="caption">Onde os projetos novos são criados.</span>
          <span class="mono caminho" data-testid="default-root">{{ root() }}</span>
        </div>
        <button class="btn" (click)="choose()">
          <svg viewBox="0 0 24 24"><path [attr.d]="icons.folder" /></svg>
          Escolher pasta
        </button>
      </div>

      @if (ws.error(); as error) {
        <p class="erro">{{ error }}</p>
      }
    </section>
  `,
  styles: `
    :host {
      flex: 1;
      background: var(--surface);
      overflow-y: auto;
    }
    .corpo {
      max-width: 720px;
      margin: 0 auto;
      padding: var(--space-8) var(--space-6);
    }
    .doc-title {
      margin: var(--space-2) 0 var(--space-6);
      font-size: 20px;
      line-height: 26px;
      font-weight: 600;
      letter-spacing: -0.02em;
    }
    .linha {
      display: flex;
      align-items: center;
      gap: var(--space-4);
      padding: var(--space-4) 0;
      border-top: 1px solid var(--border);
      border-bottom: 1px solid var(--border);
    }
    .info {
      flex: 1;
      min-width: 0;
      display: grid;
      gap: var(--space-1);
    }
    .ui {
      font: var(--font-ui);
    }
    .caminho {
      color: var(--text-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class SettingsView {
  private readonly api = inject(LINTEL_API);
  protected readonly ws = inject(Workspace);
  protected readonly icons = icons;
  protected readonly root = signal('');

  constructor() {
    void this.api.settings.get().then((s) => this.root.set(s.defaultRoot));
  }

  protected async choose(): Promise<void> {
    const folder = await this.api.settings.chooseFolder();
    if (!folder) return;
    await this.ws.run(async () => this.root.set((await this.api.settings.setDefaultRoot(folder)).defaultRoot));
  }
}
