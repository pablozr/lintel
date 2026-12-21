import { Component, inject, signal } from '@angular/core';
import {
  STAGES,
  type ProviderId,
  type ProviderStatus,
  type SavedVoiceInfo,
  type StageId,
  type VoiceChannel,
  type WorkflowSettings,
} from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { formatDate } from '../core/format';
import { icons } from '../core/icons';
import { Appearance } from '../core/appearance';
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
      <h2 class="doc-title">Aparência</h2>
      <div class="linha">
        <div class="info">
          <span class="ui">Tema</span>
          <span class="caption">Sistema segue o tema do Windows.</span>
        </div>
        <div class="seg" role="group" aria-label="Tema">
          @for (t of themes; track t.id) {
            <button
              [attr.data-testid]="'theme-' + t.id"
              [attr.aria-pressed]="look.settings().theme === t.id"
              (click)="look.set({ theme: t.id, materials: look.settings().materials })"
            >
              {{ t.label }}
            </button>
          }
        </div>
      </div>
      <div class="linha">
        <div class="info">
          <span class="ui">Materiais</span>
          <span class="caption">Grão, luz e o fundo animado. O fundo para sozinho com a janela sem foco ou com movimento reduzido.</span>
        </div>
        <button
          class="interruptor"
          role="switch"
          data-testid="materials-toggle"
          [attr.aria-checked]="look.settings().materials"
          [attr.aria-label]="'Materiais'"
          (click)="look.set({ theme: look.settings().theme, materials: !look.settings().materials })"
        >
          <span></span>
        </button>
      </div>
      @if (look.error(); as error) {
        <p class="erro">{{ error }}</p>
      }

      <h2 class="doc-title secao">Projetos</h2>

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

      <h2 class="doc-title secao">Falantes</h2>
      <div class="linha">
        <div class="info">
          <span class="ui">Reduzir ruído</span>
          <span class="caption">Limpa o áudio antes de separar quem falou. Experimental: fica desligado até o teste mostrar ganho.</span>
        </div>
        <button
          class="interruptor"
          role="switch"
          data-testid="denoise-toggle"
          aria-label="Reduzir ruído"
          [attr.aria-checked]="denoise()"
          (click)="toggleDenoise()"
        >
          <span></span>
        </button>
      </div>
      <h3 class="ui vozes-titulo">Vozes salvas</h3>
      <p class="caption nota">
        Quando você dá nome a um falante, a voz dele fica salva só neste computador, para sugerir o nome na próxima reunião. Apagar a voz
        não muda as transcrições.
      </p>
      @for (v of voices(); track v.id) {
        <div class="linha" data-testid="saved-voice">
          <div class="info">
            <span class="ui">{{ v.name }}</span>
            <span class="caption">
              {{ channelLabel[v.channel] }} · {{ v.meetings === 1 ? '1 reunião' : v.meetings + ' reuniões' }} · atualizada em
              {{ formatDate(v.updatedAt) }}@if (v.outdated) {
                · modelo de voz antigo: dê o nome de novo numa reunião
              }
            </span>
          </div>
          <button
            class="btn btn-ghost"
            data-testid="delete-voice"
            [title]="'Apagar a voz de ' + v.name"
            [attr.aria-label]="'Apagar a voz de ' + v.name"
            (click)="deleteVoice(v)"
          >
            <svg viewBox="0 0 24 24"><path [attr.d]="icons.trash" /></svg>
          </button>
        </div>
      } @empty {
        <p class="caption vazio" data-testid="no-voices">Nenhuma voz salva.</p>
      }

      <div class="secao cabeca">
        <div>
          <h2 class="doc-title">Provedores</h2>
          <p class="caption nota">O Lintel usa o login que você já tem no terminal. Ele não guarda senha nem chave.</p>
        </div>
        <button class="btn btn-ghost" [disabled]="checking()" (click)="loadProviders()">
          {{ checking() ? 'Conferindo…' : 'Conferir de novo' }}
        </button>
      </div>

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
        @if (!checking()) {
          <p class="caption">Nenhum provedor respondeu. Confira de novo.</p>
        }
      }

      @if (settings(); as s) {
        <h2 class="doc-title secao">Provedor por etapa</h2>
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
      margin: 0 0 var(--space-3);
      font: 600 15px/20px var(--font-sans);
      letter-spacing: -0.01em;
    }
    .secao {
      margin-top: var(--space-8);
    }
    .cabeca {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-4);
    }
    .nota {
      margin: calc(-1 * var(--space-2)) 0 var(--space-3);
    }
    .seg {
      display: inline-flex;
      flex: none;
      padding: 2px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--canvas);
    }
    .seg button {
      padding: 5px 12px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text-muted);
      font: 500 12px/16px var(--font-sans);
      cursor: pointer;
    }
    .seg button:hover {
      color: var(--text);
    }
    .seg button[aria-pressed='true'] {
      background: var(--surface);
      color: var(--text);
      box-shadow:
        0 0 0 1px var(--hair),
        0 1px 2px rgb(0 0 0 / 0.06);
    }
    .interruptor {
      position: relative;
      flex: none;
      width: 32px;
      height: 18px;
      padding: 0;
      border: 0;
      border-radius: 9px;
      background: var(--border-strong);
      cursor: pointer;
      transition: background var(--motion-fast) var(--motion-easing);
    }
    .interruptor span {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: var(--surface);
      box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
      transition: transform var(--motion-fast) var(--motion-easing);
    }
    .interruptor[aria-checked='true'] {
      background: var(--accent);
    }
    .interruptor[aria-checked='true'] span {
      transform: translateX(14px);
    }
    .linha {
      display: flex;
      align-items: center;
      gap: var(--space-4);
      padding: var(--space-3) 0;
      border-top: 1px solid var(--hair);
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
    .vozes-titulo {
      margin: var(--space-4) 0 var(--space-1);
      font-weight: 600;
    }
    .vazio {
      margin: 0;
      padding: var(--space-3) 0;
      border-top: 1px solid var(--hair);
    }
  `,
})
export class SettingsView {
  private readonly api = inject(LINTEL_API);
  protected readonly ws = inject(Workspace);
  protected readonly look = inject(Appearance);
  protected readonly themes = [
    { id: 'sistema', label: 'Sistema' },
    { id: 'claro', label: 'Claro' },
    { id: 'escuro', label: 'Escuro' },
  ] as const;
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
  protected readonly voices = signal<SavedVoiceInfo[]>([]);
  protected readonly denoise = signal(false);
  protected readonly channelLabel: Record<VoiceChannel, string> = { microfone: 'Pelo microfone', sistema: 'Pela chamada' };

  constructor() {
    void this.api.settings.get().then((s) => {
      this.root.set(s.defaultRoot);
      this.denoise.set(s.denoise);
    });
    void this.ws.run(async () => this.voices.set(await this.api.meetings.voices()));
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

  protected async toggleDenoise(): Promise<void> {
    await this.ws.run(async () => this.denoise.set((await this.api.settings.setDenoise(!this.denoise())).denoise));
  }

  protected async deleteVoice(voice: SavedVoiceInfo): Promise<void> {
    if (!confirm(`Apagar a voz de ${voice.name}? O Lintel deixa de sugerir esse nome pela voz.`)) return;
    await this.ws.run(async () => this.voices.set(await this.api.meetings.deleteVoice(voice.id)));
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
