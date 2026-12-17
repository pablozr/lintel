import { Component, inject, signal } from '@angular/core';
import { STAGES, type ProviderId, type ProviderStatus, type StageId, type WorkflowSettings } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { formatDate } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';

const MODE_LABEL = {
  assinatura: 'assinatura',
  'chave-api': 'chave de API',
  'configurado-no-opencode': 'provedor configurado no OpenCode',
} as const;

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

      <div class="secao">
        <h2 class="doc-title">Provedores</h2>
        <button class="btn btn-ghost" [disabled]="checking()" (click)="loadProviders()">
          {{ checking() ? 'Conferindo…' : 'Conferir de novo' }}
        </button>
      </div>
      <p class="caption nota">
        O Lintel usa o login que você já tem no terminal. Ele não guarda senha nem chave.
      </p>

      @for (p of providers(); track p.id) {
        <div class="linha provedor" data-testid="provider-status">
          <div class="info">
            <span class="ui">
              <span class="estado" [class.ok]="p.installed && p.loggedIn"></span>
              {{ p.label }}
              @if (p.loggedIn && p.mode) {
                <span class="modo" data-testid="provider-mode">{{ modeLabel[p.mode] }}</span>
              }
            </span>
            <span class="caption" data-testid="provider-detail">{{ p.detail }}</span>
            @if (!p.installed || !p.loggedIn) {
              @for (c of p.commands; track c.command) {
                <span class="caption">{{ c.label }}: <span class="mono comando">{{ c.command }}</span></span>
              }
            }
            <span class="caption">
              {{ p.consentAcceptedAt ? 'Aviso de dados aceito em ' + formatDate(p.consentAcceptedAt) + '.' : 'O aviso de dados aparece no primeiro uso.' }}
            </span>
          </div>
        </div>
      } @empty {
        <p class="caption">Conferindo os provedores…</p>
      }

      @if (settings(); as s) {
        <div class="linha">
          <div class="info">
            <span class="ui">Provedor padrão</span>
            <span class="caption">Usado nas etapas sem provedor próprio.</span>
          </div>
          <select class="input seletor" data-testid="default-provider" (change)="setDefault($any($event.target).value)">
            @for (p of providerIds; track p.id) {
              <option [value]="p.id" [selected]="p.id === s.defaultProvider">{{ p.label }}</option>
            }
          </select>
        </div>
        @for (stage of stages; track stage.id) {
          <div class="linha">
            <div class="info">
              <span class="ui">{{ stage.label }}</span>
            </div>
            <select class="input seletor" [attr.data-testid]="'stage-provider-' + stage.id" (change)="setStage(stage.id, $any($event.target).value)">
              <option value="" [selected]="!s.stageProviders[stage.id]">Padrão</option>
              @for (p of providerIds; track p.id) {
                <option [value]="p.id" [selected]="p.id === s.stageProviders[stage.id]">{{ p.label }}</option>
              }
            </select>
          </div>
        }
      }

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
    .secao {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      margin-top: var(--space-8);
    }
    .secao .doc-title {
      margin-bottom: var(--space-2);
    }
    .nota {
      display: block;
      margin-bottom: var(--space-4);
    }
    .linha {
      display: flex;
      align-items: center;
      gap: var(--space-4);
      padding: var(--space-4) 0;
      border-top: 1px solid var(--border);
    }
    .linha:last-of-type {
      border-bottom: 1px solid var(--border);
    }
    .info {
      flex: 1;
      min-width: 0;
      display: grid;
      gap: var(--space-1);
    }
    .ui {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font: var(--font-ui);
    }
    .estado {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      border: 1px solid var(--text-subtle);
    }
    .estado.ok {
      border-color: var(--success);
      background: var(--success);
    }
    .modo {
      padding: 0 var(--space-1);
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      font: var(--font-caption);
      color: var(--text-muted);
    }
    .comando {
      color: var(--text);
      user-select: all;
    }
    .caminho {
      color: var(--text-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .seletor {
      width: 200px;
    }
  `,
})
export class SettingsView {
  private readonly api = inject(LINTEL_API);
  protected readonly ws = inject(Workspace);
  protected readonly icons = icons;
  protected readonly formatDate = formatDate;
  protected readonly modeLabel = MODE_LABEL;
  protected readonly stages = STAGES;
  protected readonly providerIds = [
    { id: 'claude', label: 'Claude Code' },
    { id: 'codex', label: 'Codex' },
    { id: 'opencode', label: 'OpenCode' },
  ] as const;
  protected readonly root = signal('');
  protected readonly providers = signal<ProviderStatus[]>([]);
  protected readonly settings = signal<WorkflowSettings | null>(null);
  protected readonly checking = signal(false);

  constructor() {
    void this.api.settings.get().then((s) => this.root.set(s.defaultRoot));
    void this.api.workflow.getSettings().then((s) => this.settings.set(s));
    void this.loadProviders();
  }

  protected async loadProviders(): Promise<void> {
    this.checking.set(true);
    await this.ws.run(async () => this.providers.set(await this.api.workflow.providers()));
    this.checking.set(false);
  }

  protected async choose(): Promise<void> {
    const folder = await this.api.settings.chooseFolder();
    if (!folder) return;
    await this.ws.run(async () => this.root.set((await this.api.settings.setDefaultRoot(folder)).defaultRoot));
  }

  protected async setDefault(provider: ProviderId): Promise<void> {
    const current = this.settings();
    if (current) await this.save({ ...current, defaultProvider: provider });
  }

  protected async setStage(stage: StageId, provider: ProviderId | ''): Promise<void> {
    const current = this.settings();
    if (!current) return;
    const stageProviders = { ...current.stageProviders };
    if (provider) stageProviders[stage] = provider;
    else delete stageProviders[stage];
    await this.save({ ...current, stageProviders });
  }

  private async save(settings: WorkflowSettings): Promise<void> {
    await this.ws.run(async () => this.settings.set(await this.api.workflow.setSettings(settings)));
  }
}
