import { Component, inject, signal } from '@angular/core';
import { LINTEL_API } from '../core/api';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';

/** Formulário de projeto novo: nome e pasta onde a pasta do projeto vai ser criada. */
@Component({
  selector: 'app-new-project',
  template: `
    <form class="cartao" (submit)="$event.preventDefault(); create()">
      <p class="label">Novo projeto</p>
      <h2 class="doc-title">Criar projeto</h2>
      <p class="texto">O projeto vira uma pasta com git. Cada etapa guarda os arquivos e as versões dela ali.</p>

      <label class="campo">
        <span class="caption">Nome</span>
        <input
          class="input"
          data-testid="project-name"
          placeholder="Portal do cliente"
          maxlength="80"
          [value]="name()"
          (input)="name.set($any($event.target).value)"
          autofocus
        />
      </label>

      <div class="campo">
        <span class="caption">Pasta</span>
        <div class="pasta">
          <span class="mono caminho" data-testid="project-root">{{ root() }}</span>
          <button type="button" class="btn" (click)="chooseRoot()">
            <svg viewBox="0 0 24 24"><path [attr.d]="icons.folder" /></svg>
            Escolher pasta
          </button>
        </div>
      </div>

      @if (ws.error(); as error) {
        <p class="erro">{{ error }}</p>
      }

      <div class="acoes">
        <button type="button" class="btn btn-ghost" (click)="ws.show({ kind: 'inicio' })">Cancelar</button>
        <button type="submit" class="btn btn-primary" data-testid="create-project" [disabled]="busy() || !name().trim()">
          Criar projeto
        </button>
      </div>
    </form>
  `,
  styles: `
    :host {
      flex: 1;
      display: grid;
      place-items: start center;
      padding: var(--space-8);
      overflow-y: auto;
    }
    .cartao {
      width: 100%;
      max-width: 520px;
      margin-top: 10vh;
      padding: var(--space-6);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--surface);
    }
    .doc-title {
      margin: var(--space-2) 0 var(--space-2);
      font-size: 20px;
      line-height: 26px;
      font-weight: 600;
      letter-spacing: -0.02em;
    }
    .texto {
      margin: 0 0 var(--space-6);
      color: var(--text-muted);
    }
    .campo {
      display: grid;
      gap: var(--space-1);
      margin-bottom: var(--space-4);
    }
    .pasta {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }
    .caminho {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--text-muted);
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
      margin-top: var(--space-6);
    }
  `,
})
export class NewProject {
  private readonly api = inject(LINTEL_API);
  protected readonly ws = inject(Workspace);
  protected readonly icons = icons;
  protected readonly name = signal('');
  protected readonly root = signal('');
  protected readonly busy = signal(false);

  constructor() {
    void this.api.settings.get().then((s) => this.root.set(s.defaultRoot));
  }

  protected async chooseRoot(): Promise<void> {
    const folder = await this.api.settings.chooseFolder();
    if (folder) this.root.set(folder);
  }

  protected async create(): Promise<void> {
    if (this.busy() || !this.name().trim()) return;
    this.busy.set(true);
    await this.ws.create(this.name(), this.root());
    this.busy.set(false);
  }
}
