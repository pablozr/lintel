import { Component, computed, DestroyRef, effect, type ElementRef, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type {
  ProviderId,
  ProviderStatus,
  RunEvent,
  SkillInfo,
  StageId,
  ThreadView,
  ToolCall,
  WorkflowSettings,
} from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage } from '../core/format';
import { icons } from '../core/icons';
import { ConsentDialog } from './consent-dialog';

/** O que chegou em stream da execução que está rodando, antes de virar mensagem gravada. */
interface Draft {
  runId: string;
  text: string;
  tools: ToolCall[];
  files: string[];
}

const FINAL_STATES = new Set(['pronto', 'erro', 'cancelado']);

/** O chat de uma etapa: mensagens gravadas, o stream da execução e o composer. */
@Component({
  selector: 'app-stage-chat',
  imports: [ConsentDialog],
  template: `
    <div class="rolagem" #scroller>
      <div class="coluna">

        @for (message of thread()?.messages ?? []; track message.id) {
          @switch (message.role) {
            @case ('voce') {
              <div class="voce" data-testid="chat-user">{{ message.text }}</div>
            }
            @case ('agente') {
              <div class="agente" data-testid="chat-agent">
                <span class="quem">
                  <svg viewBox="0 0 24 24"><path [attr.d]="icons.spark" /></svg>
                  {{ providerLabel(message.provider) }} · etapa {{ stageLabel() }}
                </span>
                @for (tool of message.tools; track $index) {
                  <span class="ferramenta mono" [class.falhou]="!tool.ok">{{ tool.name }} {{ tool.detail }}</span>
                }
                @if (message.text) {
                  <p class="texto">{{ message.text }}</p>
                }
                @if (message.files.length) {
                  <details class="diff" data-testid="chat-diff">
                    <summary class="caption">
                      {{ message.files.length }} arquivo(s) alterado(s)
                      @if (message.commit) {
                        · commit <span class="mono">{{ message.commit.slice(0, 7) }}</span>
                      }
                    </summary>
                    <pre class="mono">{{ message.diff }}</pre>
                  </details>
                }
              </div>
            }
            @case ('sistema') {
              <p class="sistema caption">{{ message.text }}</p>
            }
            @case ('erro') {
              <p class="erro-msg" data-testid="chat-error">{{ message.text }}</p>
            }
          }
        }

        @if (thread()?.activeRun; as run) {
          <div class="agente" data-testid="chat-stream">
            <span class="quem">
              <svg class="pulsa" viewBox="0 0 24 24"><path [attr.d]="icons.spark" /></svg>
              {{ providerLabel(run.provider) }} · {{ run.state === 'na-fila' ? 'na fila' : 'escrevendo' }}
            </span>
            @for (tool of draft()?.tools ?? []; track $index) {
              <span class="ferramenta mono" [class.falhou]="!tool.ok">{{ tool.name }} {{ tool.detail }}</span>
            }
            @if (draft()?.text; as text) {
              <p class="texto">{{ text }}</p>
            }
          </div>
        } @else if (!thread()?.messages?.length) {
          <div class="vazio">
            <p class="label">Etapa {{ stageLabel() }}</p>
            <p>
              Peça algo para esta etapa. O que o agente escrever fica na pasta
              <span class="mono">{{ stage() }}</span>, aparece no painel ao lado e vira um commit.
            </p>
          </div>
        }
      </div>
    </div>

    <div class="coluna rodape">
      @if (status(); as s) {
        @if (!s.installed || !s.loggedIn) {
          <div class="alerta" data-testid="provider-missing">
            <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.alert" /></svg>
            <span>
              {{ s.label }} {{ s.installed ? 'não está logado' : 'não está instalado' }}. Rode no terminal:
              @for (c of loginSteps(s); track c.command) {
                <br />{{ c.label }}: <span class="mono">{{ c.command }}</span>
              }
            </span>
          </div>
        }
      }
      @if (switching()) {
        <p class="caption">
          Trocar para o {{ providerLabel(provider()) }} começa uma sessão nova, com um repasse da conversa até aqui.
        </p>
      }
      @if (error(); as e) {
        <p class="erro">{{ e }}</p>
      }
      <div class="composer">
        <textarea
          class="campo"
          data-testid="chat-input"
          rows="2"
          placeholder="Peça uma mudança ou pergunte sobre a etapa…"
          [value]="text()"
          (input)="text.set($any($event.target).value)"
          (keydown.control.enter)="send()"
        ></textarea>
        <div class="controles">
          <select class="pick" aria-label="Provedor" data-testid="chat-provider" [value]="provider()" (change)="chosen.set($any($event.target).value)">
            @for (p of providerOptions(); track p.id) {
              <option [value]="p.id" [selected]="p.id === provider()">{{ p.label }}</option>
            }
          </select>
          <select class="pick mono" aria-label="Skill" data-testid="chat-skill" (change)="skill.set($any($event.target).value)">
            @for (s of skills(); track s.name) {
              <option [value]="s.name" [selected]="s.name === skill()" [title]="s.description">/{{ s.name }}</option>
            }
          </select>
          <span class="espaco"></span>
          @if (thread()?.activeRun; as run) {
            <button class="btn" data-testid="chat-cancel" (click)="cancel(run.id)">
              <svg viewBox="0 0 24 24"><path [attr.d]="icons.stop" /></svg>
              Cancelar
            </button>
          } @else {
            <button class="btn btn-primary" data-testid="chat-send" [disabled]="!text().trim() || sending()" (click)="send()">
              Enviar <kbd>Ctrl ↵</kbd>
            </button>
          }
        </div>
      </div>
    </div>

    @if (consentFor(); as p) {
      <app-consent-dialog [provider]="p" (accepted)="accept(p.id)" (cancelled)="consentFor.set(null)" />
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
    }
    .rolagem {
      flex: 1;
      overflow-y: auto;
    }
    .coluna {
      width: 100%;
      max-width: 720px;
      margin: 0 auto;
      padding: 28px 40px 0;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .voce {
      align-self: flex-end;
      max-width: 76%;
      padding: 9px 13px;
      border-radius: 12px 12px 4px 12px;
      background: var(--hover);
      white-space: pre-wrap;
    }
    .quem {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    .quem svg {
      width: 14px;
      height: 14px;
      fill: var(--accent);
    }
    .pulsa {
      animation: pulsa 1.4s ease-in-out infinite;
    }
    @keyframes pulsa {
      50% {
        opacity: 0.35;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .pulsa {
        animation: none;
      }
    }
    .agente {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }
    .texto {
      margin: var(--space-1) 0 0;
      white-space: pre-wrap;
    }
    .ferramenta {
      color: var(--text-subtle);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ferramenta.falhou {
      color: var(--danger);
    }
    .diff {
      margin-top: var(--space-2);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: var(--space-2) var(--space-3);
    }
    .diff summary {
      cursor: pointer;
    }
    .diff pre {
      margin: var(--space-2) 0 0;
      max-height: 360px;
      overflow: auto;
      white-space: pre;
    }
    .sistema {
      margin: 0;
      text-align: center;
    }
    .erro-msg {
      margin: 0;
      color: var(--danger);
      white-space: pre-wrap;
    }
    .vazio {
      margin-top: 18vh;
      color: var(--text-muted);
      text-align: center;
    }
    .vazio p {
      margin: 0 auto var(--space-2);
      max-width: 420px;
    }
    .rodape {
      padding: 14px 28px 22px;
      gap: var(--space-2);
    }
    .alerta {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      font: var(--font-ui);
      color: var(--warning);
    }
    .composer {
      padding: var(--space-3) var(--space-3) 10px;
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--surface);
      box-shadow: 0 8px 24px -12px rgb(0 0 0 / 0.18);
      transition: border-color var(--motion-fast) var(--motion-easing);
    }
    .composer:focus-within {
      border-color: var(--border-strong);
    }
    .campo {
      width: 100%;
      resize: none;
      border: 0;
      outline: 0;
      background: transparent;
      color: var(--text);
      font: var(--font-body);
    }
    .campo::placeholder {
      color: var(--text-subtle);
    }
    .controles {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: var(--space-1);
    }
    .pick {
      height: 26px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: var(--radius-md);
      background: var(--hair);
      color: var(--text-muted);
      font: var(--font-caption);
      cursor: pointer;
    }
    .pick.mono {
      font-family: var(--font-mono);
      font-size: 11px;
    }
    .pick option {
      background: var(--surface);
      color: var(--text);
    }
    .espaco {
      flex: 1;
    }
  `,
})
export class StageChat {
  private readonly api = inject(LINTEL_API);
  readonly projectId = input.required<string>();
  readonly stage = input.required<StageId>();
  readonly stageLabel = input('');
  /** Uma execução terminou: a etapa pode ter versão nova. */
  readonly finished = output();

  protected readonly icons = icons;
  protected readonly thread = signal<ThreadView | null>(null);
  protected readonly providers = signal<ProviderStatus[]>([]);
  protected readonly skills = signal<SkillInfo[]>([]);
  private readonly settings = signal<WorkflowSettings | null>(null);
  protected readonly chosen = signal<ProviderId | null>(null);
  protected readonly skill = signal('eco');
  protected readonly text = signal('');
  protected readonly draft = signal<Draft | null>(null);
  protected readonly consentFor = signal<ProviderStatus | null>(null);
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private providersLoad: Promise<void> | null = null;

  /** O escolhido no composer; senão o da sessão, o da etapa e o padrão, nessa ordem. */
  protected readonly provider = computed<ProviderId>(() => {
    const settings = this.settings();
    return (
      this.chosen() ??
      this.thread()?.provider ??
      settings?.stageProviders[this.stage()] ??
      settings?.defaultProvider ??
      'claude'
    );
  });
  protected readonly status = computed(() => this.providers().find((p) => p.id === this.provider()));
  protected readonly switching = computed(() => {
    const current = this.thread()?.provider;
    return !!current && current !== this.provider();
  });
  protected readonly providerOptions = computed(() =>
    this.providers().length
      ? this.providers()
      : (['claude', 'codex', 'opencode'] as const).map((id) => ({ id, label: this.providerLabel(id) })),
  );

  constructor() {
    void this.api.workflow.skills().then((skills) => this.skills.set(skills));
    void this.api.workflow.getSettings().then((settings) => this.settings.set(settings));
    void this.loadProviders();

    effect(() => {
      const projectId = this.projectId();
      const stage = this.stage();
      untracked(() => {
        this.thread.set(null);
        this.draft.set(null);
        this.chosen.set(null);
        this.error.set(null);
        void this.reload(projectId, stage);
      });
    });

    effect(() => {
      this.thread();
      this.draft();
      requestAnimationFrame(() => {
        const el = this.scroller().nativeElement;
        el.scrollTop = el.scrollHeight;
      });
    });

    const stop = this.api.workflow.onEvent((event) => this.onEvent(event));
    inject(DestroyRef).onDestroy(stop);
  }

  /** Instalado, falta só logar: o comando de instalar sai da lista. */
  protected loginSteps(status: ProviderStatus) {
    return status.installed ? status.commands.filter((c) => c.label !== 'Instalar') : status.commands;
  }

  protected providerLabel(id: ProviderId | null): string {
    return { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode' }[id ?? 'claude'];
  }

  protected async send(): Promise<void> {
    if (!this.text().trim() || this.sending() || this.thread()?.activeRun) return;
    await this.loadProviders();
    const status = this.status();
    if (status && !status.consentAcceptedAt) {
      this.consentFor.set(status);
      return;
    }
    await this.submit();
  }

  protected async accept(provider: ProviderId): Promise<void> {
    this.consentFor.set(null);
    if (await this.attempt(async () => this.providers.set(await this.api.workflow.acceptConsent(provider))))
      await this.submit();
  }

  protected async cancel(runId: string): Promise<void> {
    await this.attempt(() => this.api.workflow.cancel(runId));
  }

  private async submit(): Promise<void> {
    this.sending.set(true);
    await this.attempt(async () => {
      const thread = await this.api.workflow.send({
        projectId: this.projectId(),
        stage: this.stage(),
        text: this.text(),
        provider: this.provider(),
        skill: this.skill(),
      });
      this.thread.set(thread);
      this.text.set('');
      this.chosen.set(null);
      const run = thread.activeRun;
      if (run && this.draft()?.runId !== run.id) this.draft.set({ runId: run.id, text: '', tools: [], files: [] });
    });
    this.sending.set(false);
  }

  private onEvent({ runId, projectId, stage, event }: RunEvent): void {
    if (projectId !== this.projectId() || stage !== this.stage()) return;
    if (event.type === 'estado') {
      if (FINAL_STATES.has(event.state)) {
        void this.reload(projectId, stage).then(() => this.finished.emit());
        return;
      }
      this.thread.update((t) => (t?.activeRun?.id === runId ? { ...t, activeRun: { ...t.activeRun, state: event.state } } : t));
      if (!this.thread()?.activeRun) void this.reload(projectId, stage);
      return;
    }
    const draft = this.draft()?.runId === runId ? this.draft()! : { runId, text: '', tools: [], files: [] };
    if (event.type === 'texto') this.draft.set({ ...draft, text: draft.text + event.text });
    else if (event.type === 'ferramenta') this.draft.set({ ...draft, tools: [...draft.tools, event.tool] });
    else if (event.type === 'arquivo-alterado') this.draft.set({ ...draft, files: [...draft.files, event.path] });
  }

  private async reload(projectId: string, stage: StageId): Promise<void> {
    await this.attempt(async () => {
      const thread = await this.api.workflow.thread(projectId, stage);
      if (projectId !== this.projectId() || stage !== this.stage()) return;
      this.thread.set(thread);
      if (!thread.activeRun) this.draft.set(null);
    });
  }

  private loadProviders(): Promise<void> {
    this.providersLoad ??= this.api.workflow
      .providers()
      .then((providers) => this.providers.set(providers))
      .catch((error: unknown) => {
        this.providersLoad = null;
        this.error.set(errorMessage(error));
      });
    return this.providersLoad;
  }

  /** Roda a ação e mostra o erro embaixo do composer. */
  private async attempt(action: () => Promise<unknown>): Promise<boolean> {
    this.error.set(null);
    try {
      await action();
      return true;
    } catch (error) {
      this.error.set(errorMessage(error));
      return false;
    }
  }
}
