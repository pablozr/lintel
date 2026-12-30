import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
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
import { Confirm } from '../core/confirm';
import { formatDate, initial } from '../core/format';
import { icons } from '../core/icons';
import { providerIcons } from '../core/provider-icons';
import { Appearance } from '../core/appearance';
import { Workspace } from '../core/workspace';
import { ThemePicker } from './theme-picker';

const MODE_LABEL = {
  assinatura: 'assinatura',
  'chave-api': 'chave de API',
  'configurado-no-opencode': 'provedor configurado no OpenCode',
} as const;

@Component({
  selector: 'app-settings-view',
  imports: [ThemePicker],
  template: `
    <nav class="indice" aria-label="Seções das configurações">
      @for (s of sections; track s.id) {
        <button [attr.data-secao]="s.id" [attr.aria-current]="section() === s.id ? 'page' : null" (click)="goTo(s.id)">
          <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="s.icon" /></svg>
          {{ s.label }}
        </button>
      }
    </nav>
    <div class="pagina" #pagina>
      <!-- Todas as seções ficam no DOM: trocar de seção não perde o que está digitado nem o andamento. -->
      <section [hidden]="section() !== 'aparencia'">
        <h2>Aparência</h2>
        <p class="resumo">Como o Lintel fica na tela deste computador.</p>
        <h3 id="cfg-tema">Tema</h3>
        <app-theme-picker aria-labelledby="cfg-tema" />
        <div class="grupo">
          <div class="linha">
            <div class="info">
              <span class="ui">Materiais</span>
              <span class="caption">Grão, luz e o fundo animado. O fundo para sozinho com a janela sem foco ou com movimento reduzido.</span>
            </div>
            <button
              class="interruptor"
              role="switch"
              data-testid="materials-toggle"
              aria-label="Materiais"
              [attr.aria-checked]="look.settings().materials"
              (click)="look.set({ theme: look.settings().theme, materials: !look.settings().materials })"
            >
              <span></span>
            </button>
          </div>
        </div>
        @if (look.error(); as error) {
          <p class="erro">{{ error }}</p>
        }
      </section>

      <section [hidden]="section() !== 'projetos'">
        <h2>Projetos</h2>
        <p class="resumo">Cada projeto é uma pasta sua, com o histórico guardado no git.</p>
        <div class="grupo">
          <div class="linha">
            <div class="info">
              <span class="ui">Pasta-raiz padrão</span>
              <span class="caption">Onde os projetos novos são criados.</span>
              <span class="mono caminho" data-testid="default-root" [title]="root()">{{ root() }}</span>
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
              <svg viewBox="0 0 24 24"><path [attr.d]="icons.history" /></svg>
              {{ restoring() ? 'Restaurando…' : 'Escolher cópia' }}
            </button>
          </div>
        </div>
      </section>

      <section [hidden]="section() !== 'reunioes'">
        <h2>Reuniões</h2>
        <p class="resumo">O que acontece em volta da gravação e como o Lintel reconhece quem falou.</p>
        <div class="grupo">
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
        </div>

        <h3>Vozes salvas</h3>
        <p class="caption">
          Quando você dá nome a um falante, a voz dele fica salva só neste computador, para sugerir o nome na próxima reunião. Apagar a voz
          não muda as transcrições.
        </p>
        <div class="grupo">
          @for (v of voices(); track v.id) {
            <div class="linha" data-testid="saved-voice">
              <span class="rosto" aria-hidden="true">{{ initial(v.name) }}</span>
              <div class="info">
                <span class="ui">{{ v.name }}</span>
                <span class="caption">
                  {{ channelLabel[v.channel] }} · {{ v.meetings === 1 ? '1 reunião' : v.meetings + ' reuniões' }} · atualizada em
                  {{ formatDate(v.updatedAt) }}
                </span>
                @if (v.outdated) {
                  <span class="caption atencao">Modelo de voz antigo: dê o nome de novo numa reunião.</span>
                }
              </div>
              <button
                class="btn btn-ghost icone"
                data-testid="delete-voice"
                [title]="'Apagar a voz de ' + v.name"
                [attr.aria-label]="'Apagar a voz de ' + v.name"
                (click)="deleteVoice(v)"
              >
                <svg viewBox="0 0 24 24"><path [attr.d]="icons.trash" /></svg>
              </button>
            </div>
          } @empty {
            <p class="caption vazio" data-testid="no-voices">Nenhuma voz salva. Dê nome a quem falou numa transcrição e ela aparece aqui.</p>
          }
        </div>

        <h3><label for="senha-vozes">Cópia das vozes</label></h3>
        <p class="caption">Um arquivo cifrado com a sua senha, de 10 caracteres ou mais. Sem ela, ninguém recupera as vozes.</p>
        <div class="grupo">
          <div class="linha">
            <input
              class="input"
              id="senha-vozes"
              type="password"
              autocomplete="off"
              placeholder="Senha da cópia"
              data-testid="voices-password"
              [value]="password()"
              (input)="password.set($any($event.target).value)"
            />
            <button class="btn" data-testid="save-voices" [disabled]="voicesBusy() || !voices().length || password().length < 10" (click)="backUpVoices()">Salvar cópia</button>
            <button class="btn" data-testid="restore-voices" [disabled]="voicesBusy() || password().length < 10" (click)="restoreVoices()">Restaurar</button>
          </div>
          @if (voicesNote(); as note) {
            <p class="caption vazio" role="status" data-testid="voices-note">{{ note }}</p>
          }
        </div>
      </section>

      <section [hidden]="section() !== 'provedores'">
        <h2>Provedores de IA</h2>
        <p class="resumo">O Lintel usa o login que você já tem no terminal. Ele não guarda senha nem chave.</p>
        <div class="cabeca">
          <h3>Neste computador</h3>
          <button class="btn btn-ghost" [disabled]="checking()" (click)="loadProviders()">
            {{ checking() ? 'Conferindo…' : 'Conferir de novo' }}
          </button>
        </div>
        <div class="grupo">
          @for (p of providers(); track p.id) {
            <div class="linha alta" data-testid="provider-status">
              <svg class="logo" viewBox="0 0 24 24" aria-hidden="true">
                <path [attr.d]="providerIcons[p.id].path" [attr.fill]="providerIcons[p.id].color" [attr.fill-rule]="providerIcons[p.id].rule" />
              </svg>
              <div class="info">
                <span class="ui">
                  {{ p.label }}
                  @if (p.loggedIn && p.mode) {
                    <span class="modo" data-testid="provider-mode">{{ modeLabel[p.mode] }}</span>
                  }
                </span>
                <span class="caption" data-testid="provider-detail">{{ p.detail }}</span>
                <span class="caption">
                  {{ p.consentAcceptedAt ? 'Aviso de dados aceito em ' + formatDate(p.consentAcceptedAt) + '.' : 'O aviso de dados aparece no primeiro uso.' }}
                </span>
                @if (!p.installed || !p.loggedIn) {
                  <dl class="comandos">
                    @for (c of p.commands; track c.command) {
                      <dt class="caption">{{ c.label }}</dt>
                      <dd class="mono comando">{{ c.command }}</dd>
                    }
                  </dl>
                }
              </div>
              <span class="estado" [class.ok]="p.installed && p.loggedIn">{{ p.installed && p.loggedIn ? 'Conectado' : 'Desconectado' }}</span>
            </div>
          } @empty {
            @if (checking()) {
              @for (p of providerIds; track p.id) {
                <div class="linha alta">
                  <svg class="logo" viewBox="0 0 24 24" aria-hidden="true">
                    <path [attr.d]="providerIcons[p.id].path" [attr.fill]="providerIcons[p.id].color" [attr.fill-rule]="providerIcons[p.id].rule" />
                  </svg>
                  <div class="info">
                    <span class="ui">{{ p.label }}</span>
                    <span class="caption">Conferindo o login…</span>
                  </div>
                </div>
              }
            } @else {
              <p class="caption vazio">Nenhum provedor respondeu. Confira de novo.</p>
            }
          }
        </div>

        @if (settings(); as s) {
          <h3>Quem faz cada etapa</h3>
          <p class="caption">O provedor padrão vale nas etapas sem provedor próprio.</p>
          <div class="grupo">
            <div class="linha">
              <label class="info ui" for="cfg-padrao">Provedor padrão</label>
              <select class="input seletor" id="cfg-padrao" data-testid="default-provider" (change)="setDefault($any($event.target).value)">
                @for (p of providerIds; track p.id) {
                  <option [value]="p.id" [selected]="p.id === s.defaultProvider">{{ p.label }}</option>
                }
              </select>
            </div>
            @for (stage of stages; track stage.id) {
              <div class="linha">
                <label class="info ui etapa" [attr.for]="'cfg-etapa-' + stage.id">{{ stage.label }}</label>
                <select
                  class="input seletor"
                  [class.herda]="!s.stageProviders[stage.id]"
                  [id]="'cfg-etapa-' + stage.id"
                  [attr.data-testid]="'stage-provider-' + stage.id"
                  (change)="setStage(stage.id, $any($event.target).value)"
                >
                  <option value="" [selected]="!s.stageProviders[stage.id]">Padrão ({{ labelOf(s.defaultProvider) }})</option>
                  @for (p of providerIds; track p.id) {
                    <option [value]="p.id" [selected]="p.id === s.stageProviders[stage.id]">{{ p.label }}</option>
                  }
                </select>
              </div>
            }
          </div>
        }
      </section>

      <section [hidden]="section() !== 'agentes'">
        <h2>Acesso de outros agentes</h2>
        <p class="resumo">
          Um agente de fora do app, como o Claude Code em outro repositório, consulta requisitos, decisões e falas dos projetos ligados aqui. Ele só
          lê. O texto das reuniões vai para o provedor de IA desse agente; o áudio não.
        </p>
        @if (access(); as a) {
          @if (!a.noticeAccepted) {
            <div class="grupo">
              <div class="linha">
                <p class="info">Para liberar o primeiro projeto, aceite este aviso. Confira nas configurações da conta do provedor se ele usa as conversas para treino.</p>
                <button class="btn" data-testid="agent-notice-accept" (click)="acceptAgentNotice()">Aceitar aviso</button>
              </div>
            </div>
          }
          <h3>Projetos</h3>
          <div class="grupo">
            @for (p of a.projects; track p.id) {
              <div class="linha" data-testid="agent-project">
                <div class="info">
                  <span class="ui">{{ p.name }}</span>
                  @if (p.redacting === false) {
                    <span class="caption atencao" data-testid="agent-not-redacting">Não oculta dados pessoais: nomes, CPF e telefone saem como estão.</span>
                  } @else if (p.redacting === null) {
                    <span class="caption atencao">A pasta não pôde ser lida: nada sai deste projeto.</span>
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
          </div>
          <h3>Conectar o Claude Code</h3>
          <p class="caption">Cole no PowerShell uma vez. Vale com o Lintel aberto ou fechado.</p>
          <div class="grupo">
            <div class="linha alta">
              <span class="info mono comando" data-testid="agent-command">{{ a.command }}</span>
              <button class="btn" data-testid="agent-copy-command" (click)="copyAgentCommand(a.command)">
                <svg viewBox="0 0 24 24"><path [attr.d]="copied() ? icons.check : icons.copy" /></svg>
                {{ copied() ? 'Copiado' : 'Copiar comando' }}
              </button>
            </div>
          </div>
        }
      </section>
    </div>
  `,
  styles: `
    :host {
      flex: 1;
      min-height: 0;
      display: flex;
      background: var(--surface);
    }
    .indice {
      flex: none;
      display: flex;
      flex-direction: column;
      gap: 2px;
      width: 236px;
      padding: 36px var(--space-3) var(--space-3);
      border-right: 1px solid var(--hair);
      background: var(--canvas);
    }
    .indice button {
      display: flex;
      align-items: center;
      gap: 10px;
      height: 34px;
      padding: 0 10px;
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      text-align: left;
      cursor: pointer;
      transition: background var(--motion-fast) var(--motion-easing);
    }
    .indice button:hover {
      background: var(--hover);
      color: var(--text);
    }
    .indice button[aria-current] {
      background: var(--selected);
      color: var(--text);
    }
    .pagina {
      flex: 1;
      min-width: 0;
      overflow-y: auto;
      scrollbar-gutter: stable;
      padding: 40px var(--space-8) 72px;
    }
    section {
      max-width: 640px;
      margin: 0 auto;
      animation: entrar var(--motion-base) var(--motion-easing);
    }
    @keyframes entrar {
      from {
        opacity: 0;
      }
    }
    p,
    h2,
    h3,
    dl,
    dd {
      margin: 0;
    }
    h2 {
      font: 600 22px/28px var(--font-sans);
      letter-spacing: -0.025em;
    }
    .resumo {
      margin: 6px 0 var(--space-6);
      color: var(--text-muted);
      text-wrap: pretty;
    }
    h3 {
      margin: var(--space-8) 0 var(--space-1);
      font: 600 14px/20px var(--font-sans);
      letter-spacing: -0.01em;
    }
    .resumo + h3 {
      margin-top: 0;
    }
    .cabeca h3 {
      margin: 0;
    }
    .cabeca {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: -4px;
    }
    /* Um painel só por assunto; dentro dele, filete, nunca outro cartão. */
    .grupo {
      margin-top: 10px;
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--raised);
    }
    .linha {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: 14px var(--space-4);
    }
    .grupo > * + * {
      border-top: 1px solid var(--hair);
    }
    .linha.alta {
      align-items: flex-start;
    }
    .info {
      flex: 1;
      min-width: 0;
      display: grid;
      gap: 2px;
      margin-right: var(--space-3);
      text-wrap: pretty;
    }
    .ui {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font: var(--font-ui);
    }
    .vazio {
      padding: var(--space-4);
    }
    .rosto {
      flex: none;
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--selected);
      color: var(--text-muted);
      font: 600 13px/1 var(--font-sans);
    }
    .logo {
      flex: none;
      width: 20px;
      height: 20px;
    }
    .estado {
      display: flex;
      align-items: center;
      gap: 6px;
      font: var(--font-caption);
      line-height: 18px;
      color: var(--text-subtle);
    }
    .estado::before {
      content: '';
      width: 7px;
      height: 7px;
      border: 1.5px solid currentColor;
      border-radius: 50%;
    }
    .estado.ok {
      color: var(--text-muted);
    }
    .estado.ok::before {
      border-color: var(--success);
      background: var(--success);
    }
    .modo {
      padding: 0 6px;
      border-radius: var(--radius-sm);
      background: var(--hover);
      font: var(--font-caption);
      color: var(--text-muted);
    }
    .comandos {
      margin-top: var(--space-2);
    }
    .comandos dt:not(:first-child) {
      margin-top: var(--space-2);
    }
    .comandos dd {
      width: fit-content;
      margin-top: var(--space-1);
      padding: 5px var(--space-2);
      border-radius: var(--radius-md);
      background: var(--hover);
    }
    .comando {
      line-height: 20px;
      overflow-wrap: anywhere;
      user-select: all;
    }
    .caminho {
      margin-top: 2px;
      overflow: hidden;
      color: var(--text-muted);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .seletor {
      width: 220px;
    }
    .herda:not(:focus) {
      color: var(--text-muted);
    }
    .etapa {
      color: var(--text-muted);
    }
    .linha > .input:not(.seletor) {
      flex: 1;
    }
    [hidden] {
      display: none;
    }
  `,
})
export class SettingsView {
  protected readonly sections = [
    { id: 'aparencia', label: 'Aparência', icon: icons.client },
    { id: 'projetos', label: 'Projetos', icon: icons.folder },
    { id: 'reunioes', label: 'Reuniões', icon: icons.mic },
    { id: 'provedores', label: 'Provedores de IA', icon: icons.comment },
    { id: 'agentes', label: 'Acesso de outros agentes', icon: icons.external },
  ] as const;
  protected readonly section = signal<string>('aparencia');
  private readonly page = viewChild.required<ElementRef<HTMLElement>>('pagina');
  private readonly api = inject(LINTEL_API);
  private readonly confirm = inject(Confirm);
  protected readonly ws = inject(Workspace);
  protected readonly look = inject(Appearance);
  protected readonly icons = icons;
  protected readonly providerIcons = providerIcons;
  protected readonly formatDate = formatDate;
  protected readonly initial = initial;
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

  protected goTo(id: string): void {
    this.section.set(id);
    this.page().nativeElement.scrollTop = 0;
  }

  protected labelOf(provider: ProviderId): string {
    return this.providerIds.find((p) => p.id === provider)?.label ?? provider;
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
    if (!(await this.confirm.ask({ title: `Apagar a voz de ${voice.name}?`, text: 'O Lintel deixa de sugerir esse nome pela voz.', action: 'Apagar voz', danger: true }))) return;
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
