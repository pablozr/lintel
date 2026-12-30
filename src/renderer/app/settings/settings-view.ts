import { Component, ElementRef, inject, signal } from '@angular/core';
import {
  STAGES,
  type AgentAccessView,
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
  host: { '(scroll)': 'trackSection()' },
  template: `
    <nav class="indice" aria-label="Seções das configurações">
      @for (s of sections; track s.id) {
        <button [attr.aria-current]="section() === s.id ? 'true' : null" (click)="goTo(s.id)">{{ s.label }}</button>
      }
    </nav>
    <section class="corpo">
      <h2 id="cfg-aparencia">Aparência</h2>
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

      <h2 id="cfg-projetos">Projetos</h2>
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
      <div class="linha">
        <div class="info">
          <span class="ui">Restaurar cópia</span>
          <span class="caption">Traz de volta um projeto copiado em Mais ações › Fazer cópia.</span>
        </div>
        <button class="btn" data-testid="restore-backup" [disabled]="restoring()" (click)="restoreBackup()">
          {{ restoring() ? 'Restaurando…' : 'Escolher cópia' }}
        </button>
      </div>

      <h2 id="cfg-chamadas">Chamadas</h2>
      <div class="linha">
        <div class="info">
          <span class="ui">Avisar quando uma chamada começar</span>
          <span class="caption">
            O Lintel olha só qual programa está usando o microfone. Nada sai deste computador, e nada é gravado sem você pedir. O
            navegador conta por causa do Meet, então um ditado nele também avisa.
          </span>
        </div>
        <button
          class="interruptor"
          role="switch"
          data-testid="detect-calls-toggle"
          aria-label="Avisar quando uma chamada começar"
          [attr.aria-checked]="detectCalls()"
          (click)="toggleDetectCalls()"
        >
          <span></span>
        </button>
      </div>

      <h2 id="cfg-falantes">Falantes</h2>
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
      <div class="linha vozes">
        <div class="info">
          <h3 class="ui">Vozes salvas</h3>
          <p class="caption">
        Quando você dá nome a um falante, a voz dele fica salva só neste computador, para sugerir o nome na próxima reunião. Apagar a voz
        não muda as transcrições.
          </p>
        </div>
      </div>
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
      <div class="linha">
        <div class="info">
          <label class="ui" for="senha-vozes">Cópia das vozes</label>
          <span class="caption">Um arquivo cifrado com a sua senha, de 10 caracteres ou mais. Sem ela, ninguém recupera as vozes.</span>
          @if (voicesNote(); as note) {
            <span class="caption" role="status" data-testid="voices-note">{{ note }}</span>
          }
        </div>
        <div class="copia">
          <input
            class="input senha"
            id="senha-vozes"
            type="password"
            autocomplete="off"
            placeholder="Senha"
            data-testid="voices-password"
            [value]="password()"
            (input)="password.set($any($event.target).value)"
          />
          <button class="btn" data-testid="save-voices" [disabled]="voicesBusy() || !voices().length || password().length < 10" (click)="backUpVoices()">Salvar</button>
          <button class="btn" data-testid="restore-voices" [disabled]="voicesBusy() || password().length < 10" (click)="restoreVoices()">Restaurar</button>
        </div>
      </div>

      <div class="cabeca">
        <div>
          <h2 id="cfg-provedores">Provedores</h2>
          <p class="caption">O Lintel usa o login que você já tem no terminal. Ele não guarda senha nem chave.</p>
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
        @if (checking()) {
          @for (p of providerIds; track p.id) {
            <div class="linha provedor">
              <div class="info">
                <span class="ui"><span class="estado"></span>{{ p.label }}</span>
                <span class="caption">Conferindo o login…</span>
              </div>
            </div>
          }
        } @else {
          <p class="caption vazio">Nenhum provedor respondeu. Confira de novo.</p>
        }
      }

      @if (settings(); as s) {
        <h2 id="cfg-etapas">Provedor por etapa</h2>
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

      <h2 id="cfg-agentes">Acesso de outros agentes</h2>
      <p class="caption texto">
        Um agente de fora do app, como o Claude Code em outro repositório, consulta requisitos, decisões e falas dos projetos ligados aqui. Ele só
        lê. O texto das reuniões vai para o provedor de IA desse agente; o áudio não.
      </p>
      @if (access(); as a) {
        @if (!a.noticeAccepted) {
          <div class="linha">
            <div class="info">
              <span class="caption">Para liberar o primeiro projeto, aceite este aviso. Confira nas configurações da conta do provedor se ele usa as conversas para treino.</span>
            </div>
            <button class="btn" data-testid="agent-notice-accept" (click)="acceptAgentNotice()">Aceitar aviso</button>
          </div>
        }
        @for (p of a.projects; track p.id) {
          <div class="linha" data-testid="agent-project">
            <div class="info">
              <span class="ui">{{ p.name }}</span>
              @if (p.redacting === false) {
                <span class="caption alerta" data-testid="agent-not-redacting">Não oculta dados pessoais: nomes, CPF e telefone saem como estão.</span>
              } @else if (p.redacting === null) {
                <span class="caption alerta">A pasta não pôde ser lida: nada sai deste projeto.</span>
              } @else {
                <span class="caption">Dados pessoais saem como marcadores.</span>
              }
            </div>
            <button
              class="interruptor"
              role="switch"
              data-testid="agent-share-toggle"
              [attr.data-project]="p.id"
              [attr.aria-label]="'Liberar ' + p.name"
              [attr.aria-checked]="p.shared"
              [disabled]="!a.noticeAccepted"
              (click)="setAgentAccess(p.id, !p.shared)"
            >
              <span></span>
            </button>
          </div>
        } @empty {
          <p class="caption vazio">Nenhum projeto ainda.</p>
        }
        <div class="linha">
          <div class="info">
            <span class="ui">Claude Code</span>
            <span class="caption">Cole no terminal uma vez. Vale com o Lintel aberto ou fechado.</span>
            <span class="mono comando quebra" data-testid="agent-command">{{ a.command }}</span>
          </div>
          <button class="btn" data-testid="agent-copy-command" (click)="copyAgentCommand(a.command)">{{ copied() ? 'Copiado' : 'Copiar comando' }}</button>
        </div>
      }

      @if (ws.error(); as error) {
        <p class="erro">{{ error }}</p>
      }
    </section>
  `,
  styles: `
    :host {
      flex: 1;
      display: flex;
      justify-content: center;
      align-items: flex-start;
      gap: var(--space-8);
      padding: 0 var(--space-6);
      background: var(--surface);
      overflow-y: auto;
    }
    .indice {
      position: sticky;
      top: 0;
      flex: none;
      display: grid;
      gap: 2px;
      width: 160px;
      padding-top: 40px;
    }
    .indice button {
      height: 30px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      text-align: left;
      cursor: pointer;
    }
    .indice button:hover {
      background: var(--hover);
      color: var(--text);
    }
    .indice button[aria-current] {
      background: var(--selected);
      color: var(--text);
    }
    .corpo {
      flex: 0 1 620px;
      min-width: 0;
      padding: 40px 0 96px;
    }
    h2 {
      margin: 0 0 var(--space-3);
      font: 600 18px/24px var(--font-sans);
      letter-spacing: -0.015em;
      scroll-margin-top: 40px;
    }
    .linha ~ h2,
    .cabeca {
      margin-top: 48px;
    }
    .cabeca {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-4);
      margin-bottom: var(--space-3);
    }
    .cabeca h2 {
      margin-bottom: var(--space-1);
    }
    h3,
    .cabeca p,
    .linha p {
      margin: 0;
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
    .copia {
      display: flex;
      gap: var(--space-2);
    }
    .senha {
      width: 160px;
    }
    .texto {
      margin: 0 0 var(--space-3);
    }
    .alerta {
      color: var(--warning);
    }
    .quebra {
      overflow-wrap: anywhere;
    }
    .vazio {
      margin: 0;
      padding: var(--space-3) 0;
      border-top: 1px solid var(--hair);
    }
  `,
})
export class SettingsView {
  protected readonly sections = [
    { id: 'cfg-aparencia', label: 'Aparência' },
    { id: 'cfg-projetos', label: 'Projetos' },
    { id: 'cfg-chamadas', label: 'Chamadas' },
    { id: 'cfg-falantes', label: 'Falantes' },
    { id: 'cfg-provedores', label: 'Provedores' },
    { id: 'cfg-etapas', label: 'Provedor por etapa' },
    { id: 'cfg-agentes', label: 'Outros agentes' },
  ] as const;
  protected readonly section = signal<string>('cfg-aparencia');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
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
  protected readonly detectCalls = signal(false);
  protected readonly restoring = signal(false);
  protected readonly password = signal('');
  protected readonly voicesBusy = signal(false);
  protected readonly voicesNote = signal('');
  protected readonly access = signal<AgentAccessView | null>(null);
  protected readonly copied = signal(false);
  protected readonly channelLabel: Record<VoiceChannel, string> = { microfone: 'Pelo microfone', sistema: 'Pela chamada' };

  constructor() {
    void this.api.settings.get().then((s) => {
      this.root.set(s.defaultRoot);
      this.denoise.set(s.denoise);
      this.detectCalls.set(s.detectCalls);
    });
    void this.ws.run(async () => this.voices.set(await this.api.meetings.voices()));
    void this.api.workflow.getSettings().then((s) => this.settings.set(s));
    void this.loadProviders();
    void this.ws.run(async () => this.access.set(await this.api.settings.agentAccess()));
  }

  /** A seção da vez é a última cujo título já passou do topo; no fim da rolagem, a última. */
  protected trackSection(): void {
    const el = this.host.nativeElement;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) {
      this.section.set('cfg-agentes');
      return;
    }
    const top = el.getBoundingClientRect().top + 96;
    const passed = this.sections.filter((s) => {
      const title = el.querySelector('#' + s.id);
      return title && title.getBoundingClientRect().top <= top;
    });
    this.section.set(passed.at(-1)?.id ?? 'cfg-aparencia');
  }

  protected goTo(id: string): void {
    this.host.nativeElement.querySelector('#' + id)?.scrollIntoView({ block: 'start' });
    this.section.set(id);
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

  protected async restoreBackup(): Promise<void> {
    const folder = await this.api.settings.chooseFolder();
    if (!folder) return;
    this.restoring.set(true);
    await this.ws.restoreBackup(folder);
    this.restoring.set(false);
  }

  protected async backUpVoices(): Promise<void> {
    await this.withPassword(async (password) => {
      const path = await this.api.meetings.backUpVoices(password);
      return path && `Vozes salvas em ${path}.`;
    });
  }

  protected async restoreVoices(): Promise<void> {
    await this.withPassword(async (password) => {
      const result = await this.api.meetings.restoreVoices(password);
      if (!result) return null;
      this.voices.set(result.voices);
      const kept = result.kept ? ` ${result.kept} já estavam aqui iguais ou mais novas.` : '';
      return `Vozes restauradas: ${result.restored}.${kept}`;
    });
  }

  /** A senha só sai do campo quando deu certo; com o seletor cancelado ou erro, dá para tentar de novo. */
  private async withPassword(action: (password: string) => Promise<string | null>): Promise<void> {
    this.voicesNote.set('');
    this.voicesBusy.set(true);
    await this.ws.run(async () => {
      const note = await action(this.password());
      if (!note) return;
      this.voicesNote.set(note);
      this.password.set('');
    });
    this.voicesBusy.set(false);
  }

  protected async toggleDenoise(): Promise<void> {
    await this.ws.run(async () => this.denoise.set((await this.api.settings.setDenoise(!this.denoise())).denoise));
  }

  protected async toggleDetectCalls(): Promise<void> {
    await this.ws.run(async () => this.detectCalls.set((await this.api.settings.setDetectCalls(!this.detectCalls())).detectCalls));
  }

  protected async acceptAgentNotice(): Promise<void> {
    await this.ws.run(async () => this.access.set(await this.api.settings.acceptAgentNotice()));
  }

  protected async setAgentAccess(projectId: string, shared: boolean): Promise<void> {
    await this.ws.run(async () => this.access.set(await this.api.settings.setAgentAccess(projectId, shared)));
  }

  protected async copyAgentCommand(command: string): Promise<void> {
    await this.ws.run(async () => {
      await navigator.clipboard.writeText(command);
      this.copied.set(true);
    });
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
