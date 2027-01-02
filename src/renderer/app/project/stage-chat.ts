import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type {
  ChatMessage,
  ProviderId,
  ProviderStatus,
  RunEvent,
  SendMessageInput,
  SkillInfo,
  StageId,
  ThreadView,
  ToolCall,
  WorkflowSettings,
} from '../../../shared/contracts';
import { CURRENT_STATE_SKILL } from '../../../shared/current-state';
import { LINTEL_API } from '../core/api';
import { coalescer } from '../core/coalesce';
import { Appearance } from '../core/appearance';
import { type Ask, ChatDrafts, type Composer, type Destination, destinationKey, type Sending } from '../core/chat-drafts';
import { errorMessage } from '../core/format';
import { icons } from '../core/icons';
import { effortLabel, Models } from '../core/models';
import { slashCommand } from '../core/slash-command';
import { StickToEnd } from '../core/stick-to-end';
import { Workspace } from '../core/workspace';
import { RecStrip } from '../meetings/rec-strip';
import { Recorder } from '../meetings/recorder';
import { AgentTurn, type TurnPhase } from './agent-turn';
import { ChatPicker, type PickerItem } from './chat-picker';
import { ConsentDialog } from './consent-dialog';
import { ModelPicker } from './model-picker';

/** O que chegou em stream da execução que está rodando, antes de virar mensagem gravada. */
interface Draft {
  runId: string;
  text: string;
  thinking: string;
  tools: ToolCall[];
  files: string[];
  /** O tipo do último evento: diz em que pé a resposta está. */
  last: 'pensamento' | 'texto' | 'ferramenta' | null;
  startedAt: number;
  /** Quando o raciocínio parou de chegar; null enquanto ele chega (ou ainda nem chegou). */
  thoughtUntil: number | null;
}

function newDraft(runId: string, startedAt = Date.now()): Draft {
  return { runId, text: '', thinking: '', tools: [], files: [], last: null, startedAt, thoughtUntil: null };
}

const FINAL_STATES = new Set(['pronto', 'erro', 'cancelado']);

/**
 * O texto e o raciocínio chegam fragmento a fragmento, e cada atualização refaz layout e pintura da
 * conversa inteira: juntos, a no máximo 20 por segundo, a leitura é a mesma e a tecla não espera.
 */
const STREAM_FRAME_MS = 50;
type Delta = { runId: string; at: number; event: Extract<RunEvent['event'], { type: 'texto' | 'pensamento' }> };

/** O que não deu certo aqui na tela, e como repetir exatamente isso. */
interface Failure {
  title: string;
  hint: string;
  detail: string;
  retry: () => Promise<unknown>;
}

const skillKey = (projectId: string, stage: StageId) => `lintel.pedido.${projectId}/${stage}`;

type Remembered = Pick<SendMessageInput, 'skill' | 'model' | 'effort'> & { provider?: ProviderId };

/** A mensagem gravada não diz com que skill, modelo e raciocínio foi pedida; guardados aqui, repetir pede o mesmo. */
function rememberRequest({ projectId, stage, skill, provider, model, effort }: SendMessageInput, runId: string | null): void {
  try {
    localStorage.setItem(skillKey(projectId, stage), JSON.stringify({ runId, skill, provider, model, effort }));
  } catch {
    // Sem armazenamento, repetir usa a skill da etapa.
  }
}

function rememberedRequest({ projectId, stage }: Destination, runId: string | null): Remembered | null {
  try {
    const saved = JSON.parse(localStorage.getItem(skillKey(projectId, stage)) ?? 'null') as (Remembered & { runId: string }) | null;
    return saved && saved.runId === runId ? saved : null;
  } catch {
    return null;
  }
}

const sameRequest = (a: SendMessageInput, b: SendMessageInput) =>
  a.text.trim() === b.text.trim() && a.skill === b.skill && a.provider === b.provider && a.model === b.model && a.effort === b.effort;

/** O pedido que esperava é o que acabou de ser achado. Sem a skill e o provedor ainda, vale o texto. */
const matches = (ask: Ask, sent: Sending) => (ask.input ? sameRequest(ask.input, sent.input) : ask.original === sent.ask.original);

const joined = (...parts: string[]) => parts.filter((part) => part.trim()).join('\n\n');

const has = ({ seen, input }: Sending, thread: ThreadView) =>
  thread.messages.some((m) => m.role === 'voce' && !seen.has(m.id) && m.text === input.text.trim());

const lastAsked = (thread: ThreadView) => thread.messages?.filter((m) => m.role === 'voce').at(-1);

/** O que pedir em cada etapa, para a conversa vazia não começar em branco. */
const HINTS: Record<StageId, { title: string; text: string; asks: string[] }> = {
  reunioes: {
    title: 'Comece pela reunião',
    text: 'Grave aqui ao lado, ou peça para ler as notas que você já tem.',
    asks: ['Resuma as notas da última reunião', 'Liste o que ficou sem resposta'],
  },
  ata: {
    title: 'Gere a ata',
    text: 'Decisões, pendências e quem ficou com cada uma, a partir da transcrição.',
    asks: ['Gere a ata da última reunião', '/pendencias', '/email-resumo', '/perguntas-abertas'],
  },
  requisitos: {
    title: 'Escreva os requisitos',
    text: 'Requisitos e regras de negócio a partir da ata aprovada.',
    asks: ['Gere os requisitos a partir da ata', 'Liste as dúvidas que a ata deixou'],
  },
  arquitetura: {
    title: 'Desenhe a arquitetura',
    text: 'A arquitetura e as decisões que os requisitos pedem, com as alternativas.',
    asks: ['Proponha a arquitetura', 'Compare duas alternativas de stack'],
  },
  roadmap: {
    title: 'Monte o roadmap',
    text: 'Fases, tasks e ADRs a partir da arquitetura aprovada.',
    asks: ['Monte o roadmap em fases', 'Escreva as ADRs das decisões'],
  },
};

/** O mesmo, para a etapa que já tem documento: o trabalho agora é revisar. */
const REVIEW_ASKS: Record<StageId, string[]> = {
  reunioes: ['Resuma as notas da última reunião', 'Liste o que ficou sem resposta'],
  ata: ['Confira a ata com a transcrição', '/pendencias', '/email-resumo'],
  requisitos: ['Resolva comigo os pontos em aberto', 'Confira se faltou algo da ata'],
  arquitetura: ['Aponte os riscos desta arquitetura', 'Confira se todo requisito está coberto'],
  roadmap: ['Confira a ordem e as dependências das fases', 'Detalhe a primeira fase'],
};

/** O pedido que sai quando a etapa anterior é aprovada de novo e esta já tem documento. */
const UPDATE_ASKS: Record<StageId, string> = {
  reunioes: HINTS.reunioes.asks[0]!,
  ata: 'Atualize a ata com o que mudou nas reuniões',
  requisitos: 'Atualize os requisitos com o que mudou na ata aprovada',
  arquitetura: 'Atualize a arquitetura com o que mudou nos requisitos aprovados',
  roadmap: 'Atualize o roadmap com o que mudou na arquitetura aprovada',
};

/** A skill com que a etapa começa, quando não tem o nome dela. As ADRs vêm antes e chamam o roadmap. */
const MAIN_SKILL: Partial<Record<StageId, string>> = { arquitetura: 'arquiteto', roadmap: 'adr' };

/** O que o projeto precisa saber da conversa quando o painel dela está fechado. */
export interface ChatActivity {
  provider: ProviderId;
  /** A execução em curso, com o nome curto de quem escreve. */
  run: { id: string; name: string } | null;
  /** O título do erro que pede atenção, ou null. */
  error: string | null;
  /** Dá para pedir de novo dali mesmo. */
  retry: boolean;
  /** O aviso de envio espera resposta: ele mora dentro do painel. */
  consent: boolean;
}

/** O chat de uma etapa: mensagens gravadas, o stream da execução e o composer. */
@Component({
  selector: 'app-stage-chat',
  imports: [AgentTurn, ConsentDialog, ChatPicker, ModelPicker, RecStrip],
  host: { '[class.inicio]': 'start()' },
  template: `
    <div class="rolagem" #scroller tabindex="0" role="log" aria-live="off" aria-label="Conversa">
      <div class="coluna" #coluna>

        @for (message of thread()?.messages ?? []; track message.id) {
          @switch (message.role) {
            @case ('voce') {
              <div class="voce" data-testid="chat-user">{{ message.text }}</div>
            }
            @case ('agente') {
              <div class="agente" data-testid="chat-agent">
                <app-agent-turn
                  [provider]="message.provider"
                  [label]="modelLabel(message.provider, message.model)"
                  [thinking]="message.thinking?.text ?? ''"
                  [thinkingMs]="message.thinking?.ms ?? null"
                  [tools]="message.tools"
                  [text]="message.text"
                />
                @if (message.files.length) {
                  <details class="diff" data-testid="chat-diff">
                    <summary class="caption">
                      {{ message.files.length }} {{ message.files.length === 1 ? 'arquivo alterado' : 'arquivos alterados' }}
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
              <div class="falhou" data-testid="chat-error" [attr.role]="retryable()?.id === message.id && !failure() ? 'alert' : null">
                <b>O {{ shortName(message.provider) }} não terminou o pedido</b>
                <p>{{ message.text }}</p>
                @if (retryable()?.id === message.id && !failure()) {
                  <div class="repetir">
                    <button class="btn" data-testid="chat-retry" [disabled]="sending()" (click)="retryRun()">Tentar de novo</button>
                    <span class="caption">Pede de novo a sua última mensagem, com {{ how(rerun()!) }}.</span>
                  </div>
                }
              </div>
            }
          }
        }

        @if (thread()?.activeRun; as run) {
          <div class="agente" data-testid="chat-stream">
            <app-agent-turn
              [provider]="run.provider"
              [label]="modelLabel(run.provider, run.model)"
              [phase]="streamPhase()"
              [thinking]="draft()?.thinking ?? ''"
              [startedAt]="draft()?.startedAt ?? null"
              [thoughtUntil]="draft()?.thoughtUntil ?? null"
              [tools]="draft()?.tools ?? []"
              [text]="draft()?.text ?? ''"
            />
          </div>
        } @else if (start()) {
          <div class="vazio" data-testid="chat-empty">
            <h2 class="titulo-vazio">{{ hint().title }}</h2>
            <p>{{ hint().text }}</p>
          </div>
        }

        @if (failure(); as f) {
          <div class="falhou" role="alert" data-testid="chat-failure">
            <b>{{ f.title }}</b>
            <p>{{ f.detail }}</p>
            @if (!thread()?.activeRun) {
              <div class="repetir">
                <button class="btn" data-testid="chat-retry" [disabled]="sending()" (click)="f.retry()">
                  Tentar de novo
                </button>
                <span class="caption">{{ f.hint }}</span>
              </div>
            }
          </div>
        }
      </div>
    </div>

    <div class="fim">
      <span class="so-leitor" role="status">{{ endLabel() === 'Ver resposta nova' ? 'Resposta nova no fim da conversa.' : '' }}</span>
      @if (end.away()) {
        <!-- Sem o mousedown padrão, o clique não tira o foco de quem está escrevendo. -->
        <button #irAoFim class="btn" data-testid="chat-end" (mousedown)="$event.preventDefault()" (click)="reveal()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.arrowDown" /></svg>
          {{ endLabel() }}
        </button>
      }
    </div>

    <div class="coluna rodape" #rodape>
      @if (status(); as s) {
        @if (!s.installed || !s.loggedIn) {
          <div class="alerta" data-testid="provider-missing">
            <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.alert" /></svg>
            <span>
              {{ s.label }} {{ s.installed ? 'não está logado' : 'não está instalado' }}.
              @if (loginSteps(s)[0]; as step) {
                Rode <span class="mono comando" [title]="step.label">{{ step.command }}</span> no terminal.
              }
            </span>
            <button class="link" (click)="ws.show({ kind: 'configuracoes' })">Ver em Configurações</button>
          </div>
        }
      }
      @if (switching()) {
        <p class="caption">
          Trocar para o {{ providerLabel(provider()) }} começa uma sessão nova, com um repasse da conversa até aqui.
        </p>
      }
      @if (start()) {
        <div class="sugestoes">
          @for (ask of hint().asks; track ask) {
            <button class="sugestao" [class.mono]="ask.startsWith('/')" (click)="suggest(ask)">{{ ask }}</button>
          }
        </div>
      }
      @if (kept()) {
        <p class="caption guardado" data-testid="chat-kept">
          Seu rascunho volta depois do envio.
          <button class="link" (click)="bringBack()">Trazer agora</button>
        </p>
      }
      <div class="composer">
        @if (recordingHere()) {
          <app-rec-strip (opened)="ws.open(projectId(), 'reunioes')" />
        }
        <textarea
          #entrada
          class="campo"
          data-testid="chat-input"
          rows="2"
          placeholder="Peça uma mudança ou pergunte sobre a etapa…"
          [value]="text()"
          (input)="text.set($any($event.target).value)"
          (keydown.enter)="sendByKey($event)"
          (keydown.control.enter)="sendByKey($event)"
        ></textarea>
        <div class="controles">
          <app-model-picker [provider]="provider()" [providers]="providers()" (picked)="chosen.set($event.provider)" />
          <app-chat-picker label="Skill" testid="chat-skill" [mono]="true" [items]="skillItems()" [value]="skill()" (picked)="pickSkill($event)" />
          <span class="espaco"></span>
          @if (thread()?.activeRun; as run) {
            <button class="enviar parar" data-testid="chat-cancel" title="Parar" aria-label="Parar a execução" (click)="cancel(run.id)">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.stop" /></svg>
            </button>
          } @else {
            <button
              class="enviar"
              data-testid="chat-send"
              title="Enviar (Enter)"
              aria-label="Enviar"
              [disabled]="!text().trim() || sending()"
              (click)="send()"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.arrowUp" /></svg>
            </button>
          }
        </div>
      </div>
    </div>

    @if (consentFor(); as pending) {
      <app-consent-dialog [provider]="pending.status" (accepted)="accept()" (cancelled)="consentFor.set(null)" />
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
    .rolagem:focus-visible {
      outline-offset: -2px;
    }
    /* Sem altura: o botão flutua sobre o fim da conversa e não empurra nada ao aparecer. */
    .fim {
      position: relative;
      z-index: 1;
      height: 0;
    }
    .fim .btn {
      position: absolute;
      bottom: var(--space-2);
      left: 50%;
      translate: -50%;
      box-shadow: var(--shadow-low);
    }
    .so-leitor {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    /* Conversa vazia: título e sugestões encostados no composer, embaixo. */
    :host(.inicio) .rolagem {
      display: flex;
      flex-direction: column;
    }
    :host(.inicio) .rolagem .coluna {
      margin-top: auto;
    }
    .coluna {
      width: 100%;
      max-width: 720px;
      margin: 0 auto;
      padding: 24px 20px 0;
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
    .agente {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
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
    .falhou {
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-lg);
      background: var(--hover);
      overflow-wrap: anywhere;
    }
    .falhou b {
      font-weight: 550;
    }
    .falhou p {
      margin: var(--space-1) 0 0;
      color: var(--text-muted);
      white-space: pre-wrap;
    }
    .repetir {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-3);
      margin-top: var(--space-3);
    }
    .repetir .caption {
      color: var(--text-muted);
    }
    .vazio p {
      margin: 6px 0 0;
      color: var(--text-muted);
      text-wrap: pretty;
    }
    .sugestoes {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-bottom: var(--space-1);
    }
    .sugestao {
      min-height: 32px;
      padding: 0 var(--space-3);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      text-align: left;
      cursor: pointer;
      transition:
        background var(--motion-fast) var(--motion-easing),
        color var(--motion-fast) var(--motion-easing);
    }
    .sugestao.mono {
      font: var(--font-mono);
    }
    .sugestao:hover {
      background: var(--hover);
      color: var(--text);
    }
    .rodape {
      padding: var(--space-3) var(--space-4) var(--space-4);
      gap: var(--space-2);
    }
    .alerta {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font: var(--font-caption);
      color: var(--text-muted);
    }
    .alerta .icon {
      flex: none;
      color: var(--warning);
    }
    .alerta span {
      flex: 1;
      min-width: 0;
    }
    .alerta .comando {
      color: var(--text);
      user-select: all;
    }
    .guardado {
      margin: 0;
    }
    .link {
      flex: none;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--accent-ink);
      font: inherit;
      cursor: pointer;
    }
    .link:hover {
      text-decoration: underline;
    }
    .composer {
      padding: var(--space-3) var(--space-3) 10px;
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--raised);
      box-shadow: var(--shadow-low);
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
    .enviar {
      display: grid;
      flex: none;
      place-items: center;
      width: 30px;
      height: 30px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: var(--text);
      color: var(--canvas);
      cursor: pointer;
      transition: opacity var(--motion-fast) var(--motion-easing);
    }
    .enviar svg {
      width: 16px;
      height: 16px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.25;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .enviar.parar svg {
      width: 11px;
      height: 11px;
      fill: currentColor;
    }
    .enviar:hover:not(:disabled) {
      opacity: 0.85;
    }
    .enviar:disabled {
      background: var(--selected);
      color: var(--text-subtle);
      cursor: default;
    }
  `,
})
export class StageChat {
  private readonly api = inject(LINTEL_API);
  protected readonly ws = inject(Workspace);
  private readonly rec = inject(Recorder);
  private readonly models = inject(Models);
  private readonly appearance = inject(Appearance);
  private readonly injector = inject(Injector);
  readonly projectId = input.required<string>();
  readonly stage = input.required<StageId>();
  readonly stageLabel = input('');
  /** A etapa já tem documento: a conversa vazia convida a revisar, não a criar. */
  readonly hasDocument = input(false);
  readonly approved = input(false);
  /** O projeto tem um repositório ligado nesta máquina: a skill que lê o código aparece (ADR-0049). */
  readonly codeLinked = input(false);
  /** Uma execução terminou: a etapa pode ter versão nova. */
  readonly finished = output();
  readonly activityChange = output<ChatActivity>();

  protected readonly icons = icons;
  protected readonly thread = signal<ThreadView | null>(null);
  protected readonly providers = signal<ProviderStatus[]>([]);
  protected readonly skills = signal<SkillInfo[]>([]);
  private readonly settings = signal<WorkflowSettings | null>(null);
  /** As skills desta etapa, na ordem do catálogo. */
  protected readonly stageSkills = computed(() => {
    const stage = this.stage();
    const linked = this.codeLinked();
    return this.skills().filter((s) => (!s.stages || s.stages.includes(stage)) && (linked || s.name !== CURRENT_STATE_SKILL));
  });
  private readonly destination = computed<Destination>(() => ({ projectId: this.projectId(), stage: this.stage() }));
  private readonly drafts = inject(ChatDrafts);
  /** O que foi escrito, escolhido e pedido na etapa aberta. */
  private readonly composer = computed(() => this.drafts.of(this.destination()));
  protected readonly text = this.field('text', (text) => this.drafts.write(this.destination(), text));
  /** O rascunho que deu lugar à revisão no campo: volta quando ela sai. */
  protected readonly kept = this.field('kept');
  /** O provedor escolhido no seletor; null é o da etapa. */
  protected readonly chosen = this.field('provider');
  private readonly pickedSkill = this.field('skill');
  /** A skill do composer: a escolhida, se ainda existe na lista; senão a da etapa, senão `eco`. */
  protected readonly skill = computed(() => {
    const names = this.stageSkills().map((s) => s.name);
    const picked = this.pickedSkill();
    if (picked && names.includes(picked)) return picked;
    const main = MAIN_SKILL[this.stage()] ?? this.stage();
    return names.includes(main) ? main : 'eco';
  });
  protected pickSkill(name: string): void {
    this.pickedSkill.set(name);
  }
  private readonly destroyRef = inject(DestroyRef);
  protected readonly draft = signal<Draft | null>(null);
  protected readonly consentFor = signal<{ status: ProviderStatus; ask: Ask } | null>(null);
  protected readonly sending = computed(() => !!this.composer().sending);
  private readonly busy = computed(() => this.sending() || !!this.consentFor() || !!this.thread()?.activeRun);
  /** Some ao trocar de etapa ou de projeto na mesma hora: o botão dela nunca vale para outra. */
  private readonly localFailure = linkedSignal<object, Failure | null>({ source: this.destination, computation: () => null });
  protected readonly failure = computed<Failure | null>(() => this.localFailure() ?? this.sendFailure());
  /** A do envio espera na etapa dele, mesmo que a pessoa não estivesse aqui quando ele falhou. */
  private readonly sendFailure = computed<Failure | null>(() => {
    const { failed } = this.composer();
    if (!failed || this.sending() || this.consentFor()) return null;
    const { ask, detail } = failed;
    return { title: 'Não deu para enviar o pedido', detail, hint: this.repeatHint(ask), retry: () => this.repeat(ask) };
  });
  /** O erro que encerrou a conversa: só ele pode ser repetido, e nunca com uma execução em curso. */
  protected readonly retryable = computed<ChatMessage | null>(() => {
    const thread = this.thread();
    const { projectId, stage } = this.destination();
    if (!thread || thread.activeRun || thread.projectId !== projectId || thread.stage !== stage) return null;
    const last = thread.messages.at(-1);
    return last?.role === 'erro' && thread.messages.some((m) => m.role === 'voce') ? last : null;
  });
  protected readonly activity = computed<ChatActivity>(() => {
    const run = this.thread()?.activeRun;
    const failed = this.retryable();
    const failure = this.failure();
    return {
      provider: this.provider(),
      run: run ? { id: run.id, name: this.shortName(run.provider) } : null,
      error: failure?.title ?? (failed ? `O ${this.shortName(failed.provider)} não terminou o pedido` : null),
      retry: !!failed && !failure,
      consent: !!this.consentFor(),
    };
  });
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly coluna = viewChild.required<ElementRef<HTMLElement>>('coluna');
  private readonly entrada = viewChild.required<ElementRef<HTMLTextAreaElement>>('entrada');
  private readonly rodape = viewChild.required<ElementRef<HTMLElement>>('rodape');
  private readonly irAoFim = viewChild<ElementRef<HTMLElement>>('irAoFim');
  protected readonly end = new StickToEnd(() => this.scroller().nativeElement);
  /** A última resposta ou erro da conversa. */
  private readonly latest = computed(() => {
    const failure = this.failure();
    const last = this.thread()?.messages.filter((m) => m.role === 'agente' || m.role === 'erro').at(-1);
    return { id: failure ?? last?.id, error: !!failure || last?.role === 'erro' };
  });
  /** A última que a pessoa viu chegar, enquanto acompanhava o fim. */
  private readonly seen = linkedSignal<{ following: boolean; id: unknown }, unknown>({
    source: () => ({ following: this.end.following(), id: this.latest().id }),
    computation: ({ following, id }, previous) => (following || !previous ? id : previous.value),
  });
  protected readonly endLabel = computed(() => {
    const { id, error } = this.latest();
    if (!id || id === this.seen()) return 'Ir para o fim';
    return error ? 'Ver o erro' : 'Ver resposta nova';
  });
  private providersLoad: Promise<void> | null = null;
  private catalogsLoad: Promise<unknown> | null = null;
  private readonly catalogs = signal(false);
  /** A leitura da conversa da etapa aberta. */
  private loading: Promise<void> = Promise.resolve();
  private readonly deltas = coalescer<Delta>((items) => this.applyDeltas(items), STREAM_FRAME_MS);
  /** Gravando a reunião deste projeto: a onda aparece em cima do composer, em qualquer etapa. */
  protected readonly recordingHere = computed(
    () => (this.rec.state() === 'gravando' || this.rec.state() === 'parando') && this.rec.projectId() === this.projectId(),
  );

  /** O pedido que "Tentar de novo" repete quando a execução falhou: o mesmo, não o que os seletores mostram agora. */
  protected readonly rerun = computed<SendMessageInput | null>(() => {
    const asked = this.retryable() && lastAsked(this.thread()!);
    if (!asked) return null;
    const at = this.destination();
    const saved = rememberedRequest(at, asked.runId);
    const provider = saved?.provider ?? asked.provider ?? this.provider();
    const model = saved?.provider ? { model: saved.model ?? null, effort: saved.effort ?? null } : this.models.choice(provider);
    return { ...at, text: asked.text, provider, skill: saved?.skill ?? this.skill(), ...model };
  });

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
  protected readonly hint = computed(() => {
    const stage = this.stage();
    if (stage === 'reunioes' && this.recordingHere())
      return { title: 'Gravando a reunião', text: 'Pare a gravação quando terminar; as notas e a ata partem da transcrição.', asks: [] };
    if (!this.hasDocument()) return HINTS[stage];
    const asks = REVIEW_ASKS[stage];
    if (stage === 'reunioes') return { title: 'Pergunte sobre a reunião', text: 'O agente lê as notas e a transcrição deste projeto.', asks };
    if (this.approved())
      return { title: `${this.stageLabel()} em dia`, text: 'Esta versão está aprovada. Uma mudança cria outra, que pede nova aprovação.', asks };
    return { title: `O que mudar em ${this.stageLabel()}?`, text: 'Peça um ajuste, ou passe o mouse no documento para comentar um trecho.', asks };
  });
  /**
   * Conversa sem mensagem: o composer fica no meio, com o título e as sugestões. Enquanto a thread
   * carrega, segue o que estava, para a troca de etapa não piscar o composer entre o meio e o rodapé.
   */
  protected readonly start = linkedSignal<ThreadView | null, boolean>({
    source: this.thread,
    computation: (thread, previous) =>
      thread ? !thread.messages.length && !thread.activeRun : (previous?.value ?? true),
  });
  protected readonly streamPhase = computed<TurnPhase>(() => {
    if (this.thread()?.activeRun?.state === 'na-fila') return 'na-fila';
    const last = this.draft()?.last;
    return last === 'texto' ? 'escrevendo' : last === 'ferramenta' ? 'ferramentas' : 'pensando';
  });
  protected readonly switching = computed(() => {
    const current = this.thread()?.provider;
    return !!current && current !== this.provider();
  });
  protected readonly skillItems = computed<PickerItem[]>(() =>
    this.stageSkills().map((s) => ({ id: s.name, label: '/' + s.name, title: s.description })),
  );

  constructor() {
    // Se falhar, o envio tenta de novo e diz o que houve.
    void this.loadCatalogs().catch(() => undefined);
    void this.loadProviders().catch((error: unknown) => this.fail(this.providersFailure(), error));

    effect(() => {
      const projectId = this.projectId();
      const stage = this.stage();
      untracked(() => {
        this.deltas.drop();
        this.end.reset();
        this.thread.set(null);
        this.draft.set(null);
        this.drafts.open({ projectId, stage });
        this.consentFor.set(null);
        this.loading = this.reload(projectId, stage);
      });
    });

    // Os nomes dos modelos na conversa vêm da lista de cada provedor que respondeu.
    effect(() => {
      for (const m of this.thread()?.messages ?? []) if (m.provider) void this.models.load(m.provider);
    });

    // Outra conversa com a mesma altura não muda o tamanho de nada: esta medida a leva ao fim.
    effect(() => {
      this.thread();
      requestAnimationFrame(() => this.end.settle());
    });
    effect(() => this.watchScroll(this.scroller().nativeElement, this.coluna().nativeElement));
    // O botão some ao chegar ao fim, por clique ou rolagem: o foco que estava nele passa para a conversa.
    effect(() => {
      const button = this.irAoFim()?.nativeElement;
      if (button && !this.end.away() && button.matches(':focus')) this.scroller().nativeElement.focus();
    });
    effect(() => this.activityChange.emit(this.activity()));
    effect(() => this.publishRun());

    const stop = this.api.workflow.onEvent((event) => this.onEvent(event));
    this.destroyRef.onDestroy(() => {
      stop();
      this.deltas.drop();
    });
  }

  /** Com a execução viva, o "Gerar" da etapa sem documento espera por ela. */
  private publishRun(): void {
    const thread = this.thread();
    const run = thread?.activeRun;
    this.ws.writing.set(run ? { projectId: thread.projectId, stage: thread.stage, name: this.shortName(run.provider) } : null);
  }

  /** Instalado, falta só logar: o comando de instalar sai da lista. */
  protected loginSteps(status: ProviderStatus) {
    return status.installed ? status.commands.filter((c) => c.label !== 'Instalar') : status.commands;
  }

  /** Vai para o fim da conversa. Com o painel fechado não há o que rolar: quem abre chama de novo. */
  reveal(): void {
    this.end.reveal();
  }

  /** O fim muda com a rolagem e com qualquer mudança de tamanho: texto, bloco aberto, zoom ou painel. */
  private watchScroll(scroller: HTMLElement, column: HTMLElement): void {
    const opening = (event: Event) => {
      if ((event.target as Element).closest('details:not([open]) > summary, [aria-expanded="false"]')) this.end.hold();
    };
    const sizes = new ResizeObserver(() => this.end.settle());
    sizes.observe(scroller);
    sizes.observe(column);
    this.destroyRef.onDestroy(() => sizes.disconnect());
    scroller.addEventListener('scroll', () => this.end.scrolled(), { passive: true });
    // Na captura: o bloco ainda está fechado.
    scroller.addEventListener('click', opening, { capture: true });
  }

  focusComposer(): void {
    this.entrada().nativeElement.focus();
  }

  /** "Gerar" da etapa vazia: o pedido vai escrito para o composer, sem apagar rascunho; quem envia é a pessoa. */
  startStage(): void {
    if (this.text().trim()) this.focusComposer();
    else this.suggest(HINTS[this.stage()].asks[0]!);
  }

  /**
   * A etapa anterior acabou de ser aprovada: o pedido desta sai sozinho, pelo mesmo caminho do envio.
   * Sem a conversa carregada, ele só fica escrito no campo, e o rascunho de antes volta depois dele.
   */
  async generate(update: boolean): Promise<void> {
    const destination = this.destination();
    await this.loading;
    if (this.destroyRef.destroyed || destination !== this.destination() || this.thread()?.activeRun) return;
    const first = HINTS[destination.stage].asks[0]!;
    const again = UPDATE_ASKS[destination.stage];
    const ask = update ? again : first;
    // Um pedido automático que não saiu dá lugar ao novo: ele não é rascunho da pessoa.
    if ([first, again].includes(this.text())) this.text.set('');
    if (this.thread()) return this.sendReview(ask);
    this.kept.set(joined(this.kept(), this.text()));
    this.suggest(ask);
  }

  /** Enter envia e Shift+Enter quebra a linha. O Enter que fecha uma composição de texto não é envio, nem a tecla presa. */
  protected sendByKey(event: Event): void {
    if ((event as KeyboardEvent).isComposing) return;
    event.preventDefault();
    if (!(event as KeyboardEvent).repeat) void this.send();
  }

  /** Sugestão do estado vazio: vai para o composer, para a pessoa ajustar antes de enviar. */
  protected suggest(ask: string): void {
    this.write(ask);
    this.focusComposer();
  }

  /** Um campo do composer da etapa aberta, guardado fora da conversa. */
  private field<K extends keyof Composer>(name: K, set = (value: Composer[K]) => this.drafts.patch(this.destination(), { [name]: value })) {
    return Object.assign(computed(() => this.composer()[name]), { set });
  }

  private write(text: string): void {
    this.text.set(text);
    this.entrada().nativeElement.value = text;
  }

  protected bringBack(): void {
    this.suggest(joined(this.text(), this.kept()));
    this.kept.set('');
  }

  /** O nome do modelo, como no chip do composer. Antes da lista chegar, o nome do provedor. */
  protected modelLabel(provider: ProviderId | null, model: string | null): string {
    const id = provider ?? 'claude';
    const option = this.models.option(id, model);
    if (model === null) return option?.description || this.providerLabel(id);
    return option?.label ?? model;
  }

  protected providerLabel(id: ProviderId | null): string {
    return { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode' }[id ?? 'claude'];
  }

  protected shortName(id: ProviderId | null): string {
    return { claude: 'Claude', codex: 'Codex', opencode: 'OpenCode' }[id ?? 'claude'];
  }

  /**
   * A revisão em lote do documento: entra no composer e sai como uma mensagem sua; o rascunho que
   * estava lá volta depois. Com um pedido em andamento, ela espera no composer, embaixo do que já havia.
   */
  async sendReview(text: string): Promise<void> {
    const busy = this.busy();
    // A barra só chama a skill no começo do campo: esse pedido nunca vai para baixo de outro texto.
    if (busy && !text.startsWith('/')) return this.suggest(joined(this.text(), text));
    this.kept.set(joined(this.kept(), this.text()));
    this.suggest(text);
    if (busy) return;
    await this.send();
  }

  protected async send(): Promise<void> {
    const original = this.text();
    if (!original.trim() || this.busy()) return;
    const at = this.destination();
    // Antes de a conversa e as listas chegarem, os seletores ainda não mostram a skill e o provedor da etapa.
    const known = this.catalogs() && !!this.shown(at) && !this.missingSkill();
    await this.submit({ at, original, input: known ? this.compose(original) : null });
  }

  /** O pedido que o campo e os seletores mostram. */
  private compose(original: string): SendMessageInput {
    const provider = this.provider();
    return { ...this.destination(), ...slashCommand(original, this.skill(), this.stageSkills()), provider, ...this.models.choice(provider) };
  }

  private missingSkill(): string | null {
    const picked = this.pickedSkill();
    return picked && !this.stageSkills().some((s) => s.name === picked) ? picked : null;
  }

  protected async accept(): Promise<void> {
    const pending = this.consentFor();
    if (!pending || !this.onScreen(pending.ask.at)) return;
    this.consentFor.set(null);
    await this.submit(pending.ask, true);
  }

  /** O mesmo pedido que falhou, mesmo que o campo e os seletores tenham mudado: o que eles mostram sai pelo botão de enviar. */
  private async repeat(ask: Ask): Promise<void> {
    if (!this.onScreen(ask.at) || this.busy() || this.composer().failed?.ask !== ask) return;
    await this.submit(ask);
  }

  private repeatHint({ original, input }: Ask): string {
    const choice = { skill: this.skill(), provider: this.provider() };
    const now = input && slashCommand(this.text(), choice.skill, this.stageSkills());
    const same = !input || (now?.skill === input.skill && sameRequest(input, { ...input, provider: choice.provider, ...this.models.choice(choice.provider) }));
    const inField = original !== null && original === this.text();
    if (inField && same) return 'O texto continua no campo.';
    const text = (input?.text ?? original ?? '').trim().replace(/\s+/g, ' ');
    return `Repete “${text.length > 60 ? text.slice(0, 59) + '…' : text}”${input ? ` com ${this.how(input)}` : ''}.${inField ? '' : ' O campo não muda.'}`;
  }

  /** O modelo e o raciocínio só aparecem quando não são os escolhidos agora para o provedor. */
  protected how({ skill, provider, model, effort }: SendMessageInput): string {
    const how = `/${skill} no ${this.shortName(provider)}`;
    const now = this.models.choice(provider);
    if ((model ?? null) === (now.model ?? null) && (effort ?? null) === (now.effort ?? null)) return how;
    const level = effort ? effortLabel(effort).toLowerCase() : 'padrão';
    return `${how} (modelo ${model ? this.modelLabel(provider, model) : 'padrão'}, raciocínio ${level})`;
  }

  /** Pede de novo a última mensagem da pessoa, pelo mesmo caminho do envio; o campo não muda. */
  async retryRun(): Promise<void> {
    const at = this.destination();
    const failed = { title: 'Não deu para enviar o pedido', hint: 'O campo não foi mudado.', retry: () => this.retryRun() };
    await this.attempt(failed, async () => {
      await this.loadCatalogs();
      const input = this.rerun();
      if (!input || !this.onScreen(at) || this.busy()) return;
      await this.submit({ at, original: null, input });
    });
  }

  async cancel(runId: string): Promise<void> {
    await this.attempt(
      { title: 'Não deu para cancelar a execução', hint: '', retry: () => this.cancel(runId) },
      () => this.api.workflow.cancel(runId),
    );
  }

  private async submit(ask: Ask, accept = false): Promise<void> {
    const { at } = ask;
    // Repetir só dispensa o erro quando o pedido sai: recusar o aviso do provedor não pode perdê-lo.
    const again = this.drafts.of(at).failed?.ask === ask;
    this.drafts.patch(at, { sending: ask, ...(again ? {} : { failed: null }) });
    this.localFailure.set(null);
    this.reveal();
    // Lido antes de esperar: a recarga da conversa resolve o envio sem resposta e o apaga daqui.
    const lost = this.drafts.of(at).unsure;
    try {
      await this.deliver(ask, lost, again, accept);
    } catch (error) {
      // O provedor pode ter saído do ar ou perdido o login: a próxima tentativa pergunta de novo.
      this.providersLoad = null;
      if (this.onScreen(at)) this.localFailure.set(null);
      // A pessoa pode ter saído depois de uma leitura achar o pedido: ele foi feito, não há o que acusar.
      if (!this.landed(ask, lost)) this.drafts.patch(at, { failed: { ask, detail: errorMessage(error) } });
    }
    this.drafts.patch(at, { sending: null });
  }

  /** O envio sem resposta já foi achado, e é este pedido: ele termina aqui, sem outro envio. */
  private landed(ask: Ask, lost: Sending | null): boolean {
    // Repetir a execução que falhou só vale enquanto ela for a última da conversa.
    if (!lost?.arrived || (ask.original !== null && !matches(ask, lost))) return false;
    this.drafts.patch(ask.at, { failed: null });
    this.clearField(ask.at, ask.original);
    return true;
  }

  /** Termina com o pedido feito, ou com a tela mostrando por que ele espera; fora disso, lança. */
  private async deliver(ask: Ask, lost: Sending | null, again: boolean, accept: boolean): Promise<void> {
    const { at, original } = ask;
    // Quem saiu não vê o aviso do provedor nem o que já está rodando: o pedido espera a pessoa voltar.
    const stay = () => {
      if (!this.onScreen(at)) throw new Error('Você saiu da etapa antes de o pedido ser enviado.');
    };
    if (accept && ask.input) this.providers.set(await this.api.workflow.acceptConsent(ask.input.provider));
    else await this.loadProviders();
    await this.loadCatalogs();
    // Quem saiu e voltou espera a conversa: sem ela, uma resposta perdida não teria como ser reconhecida.
    for (let seen: unknown; seen !== this.loading; ) await (seen = this.loading);
    stay();
    // Sem saber o que já havia na conversa, uma resposta perdida viraria pedido em dobro: se não der para ler, não envia.
    if (!this.shown(at)) {
      await this.read(at);
      stay();
    }
    const input = (ask.input ??= this.firstInput(original ?? ''));
    // O envio anterior ficou sem resposta: antes de mandar outro, confere se ele chegou.
    if (lost && !lost.arrived) {
      await this.read(at);
      stay();
    }
    if (this.landed(ask, lost)) return;
    const before = this.thread()!;
    if (before.activeRun) {
      if (original === null || original === this.text()) return;
      throw new Error('O agente já está trabalhando nesta etapa.');
    }
    const status = this.providers().find((p) => p.id === input.provider);
    // O alerta em cima do campo é sobre o provedor do seletor; o deste pedido pode ser outro.
    const alerted = !again && input.provider === this.provider();
    if (!status || (!alerted && (status.installed === false || status.loggedIn === false)))
      throw new Error(`O ${this.shortName(input.provider)} não está instalado ou logado. O pedido não foi mandado a outro.`);
    if (!status.consentAcceptedAt) {
      this.consentFor.set({ status, ask });
      return;
    }
    const seen = new Set(before.messages.filter((m) => m.role === 'voce').map((m) => m.id));
    const sent: Sending = { ask, input, seen, arrived: false };
    let thread: ThreadView;
    try {
      thread = await this.api.workflow.send(input);
    } catch (error) {
      this.drafts.patch(at, { unsure: sent });
      await this.read(at).catch(() => {
        // Sem conseguir reler, vale a conversa que a tela já recebeu pelo evento da execução.
        const shown = this.onScreen(at) ? this.shown(at) : null;
        if (shown && has(sent, shown)) this.delivered(shown, sent);
      });
      // Outra tela também pode tê-lo achado, e já ter limpado o campo.
      if (sent.arrived) return;
      throw error;
    }
    this.delivered(thread, sent);
  }

  /** O pedido feito antes de a tela saber a skill e o provedor da etapa. */
  private firstInput(original: string): SendMessageInput {
    const gone = this.missingSkill();
    const input = this.compose(original);
    if (!gone || input.skill !== this.skill()) return input;
    this.pickedSkill.set(null);
    throw new Error(`A skill /${gone} não está disponível nesta etapa. Sem ela, o pedido sai com /${input.skill}.`);
  }

  private onScreen(destination: Destination): boolean {
    return !this.destroyRef.destroyed && destinationKey(destination) === destinationKey(this.destination());
  }

  /** A conversa na tela, se for a do destino do pedido. */
  private shown({ projectId, stage }: Destination): ThreadView | null {
    const thread = this.thread();
    return thread?.projectId === projectId && thread.stage === stage ? thread : null;
  }

  /** Lê a conversa do main. Se ela já tem o envio que ficou sem resposta, tudo segue como num que deu certo. */
  private async read(at: Destination): Promise<void> {
    const asked = this.drafts.of(at).unsure;
    const thread = await this.api.workflow.thread(at.projectId, at.stage);
    const lost = this.drafts.of(at).unsure;
    if (lost && has(lost, thread)) return this.delivered(thread, lost);
    // Com a pessoa fora, o que não foi achado continua em dúvida até ela voltar.
    if (!this.onScreen(at)) return;
    // Uma leitura pedida antes do envio não prova que ele não chegou.
    if (lost && lost === asked) this.drafts.patch(at, { unsure: null });
    this.thread.set(thread);
  }

  /** O pedido foi gravado, mesmo que a pessoa já tenha saído da etapa. */
  private delivered(thread: ThreadView, sent: Sending): void {
    const { ask, input } = sent;
    const { at } = ask;
    sent.arrived = true;
    const last = lastAsked(thread);
    if (last?.text === input.text.trim()) rememberRequest(input, last.runId);
    const { unsure, failed, provider, sending } = this.drafts.of(at);
    this.drafts.patch(at, {
      unsure: unsure === sent ? null : unsure,
      // O erro que dizia que ele não saiu deixou de ser verdade; o de outro pedido continua.
      failed: failed && matches(failed.ask, sent) ? null : failed,
      provider: provider === input.provider ? null : provider,
    });
    // Com outro pedido a caminho, o texto é dele: quem o envia decide.
    if (!sending || sending === ask) this.clearField(at, ask.original);
    if (!this.onScreen(at)) return;
    this.localFailure.set(null);
    // Uma resposta atrasada não desfaz o que a tela já leu depois dela.
    if ((this.shown(at)?.messages.length ?? 0) > thread.messages.length) return;
    this.settle(() => this.thread.set(thread));
    const run = thread.activeRun;
    if (run && this.draft()?.runId !== run.id) this.draft.set(newDraft(run.id));
  }

  private clearField(at: Destination, original: string | null): void {
    this.drafts.sent(at, original);
    if (this.onScreen(at)) this.entrada().nativeElement.value = this.text();
  }

  /** A primeira mensagem tira o composer do meio: ele desce até o rodapé em vez de pular. */
  private settle(change: () => void): void {
    const box = this.rodape().nativeElement;
    const before = this.start() ? box.getBoundingClientRect().top : null;
    change();
    if (before === null || this.start() || this.appearance.reducedMotion()) return;
    afterNextRender(
      () => {
        const offset = before - box.getBoundingClientRect().top;
        box.animate([{ transform: `translateY(${offset}px)` }, { transform: 'none' }], {
          duration: 180,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
        });
      },
      { injector: this.injector },
    );
  }

  private onEvent({ runId, projectId, stage, event }: RunEvent): void {
    if (projectId !== this.projectId() || stage !== this.stage()) return;
    if (event.type === 'texto' || event.type === 'pensamento') return this.deltas.push({ runId, event, at: Date.now() });
    // O que não é fragmento só entra depois do que já chegou, para a ordem valer.
    this.deltas.flush();
    if (event.type === 'estado') {
      if (FINAL_STATES.has(event.state)) {
        void this.reload(projectId, stage).then(() => this.finished.emit());
        return;
      }
      this.thread.update((t) => (t?.activeRun?.id === runId ? { ...t, activeRun: { ...t.activeRun, state: event.state } } : t));
      // O cronômetro conta da hora em que o provedor começou, não de quando entrou na fila.
      const queued = this.draft();
      if (event.state === 'rodando' && queued?.runId === runId && !queued.last) this.draft.set({ ...queued, startedAt: Date.now() });
      if (!this.thread()?.activeRun) void this.reload(projectId, stage);
      return;
    }
    const draft = this.draftOf(runId);
    if (event.type === 'ferramenta')
      this.draft.set({ ...this.stopThinking(draft), tools: [...draft.tools, event.tool], last: 'ferramenta' });
    else if (event.type === 'arquivo-alterado') this.draft.set({ ...draft, files: [...draft.files, event.path] });
  }

  private draftOf(runId: string): Draft {
    return this.draft()?.runId === runId ? this.draft()! : newDraft(runId);
  }

  private applyDeltas(items: Delta[]): void {
    let draft = this.draft();
    // A hora é a da chegada: minimizado, o Chromium atrasa o timer e o raciocínio pareceria maior.
    for (const { runId, event, at } of items) {
      if (draft?.runId !== runId) draft = newDraft(runId, at);
      draft =
        event.type === 'pensamento'
          ? { ...draft, thinking: draft.thinking + event.text, last: 'pensamento', thoughtUntil: null }
          : { ...this.stopThinking(draft, at), text: draft.text + event.text, last: 'texto' };
    }
    this.draft.set(draft);
  }

  /** O raciocínio para quando chega outra coisa: o cronômetro fica no último instante dele. */
  private stopThinking(draft: Draft, at = Date.now()): Draft {
    return draft.last === 'pensamento' ? { ...draft, thoughtUntil: at } : draft;
  }

  private async reload(projectId: string, stage: StageId): Promise<void> {
    const failed = { title: 'Não deu para carregar a conversa', hint: '', retry: () => this.reload(projectId, stage) };
    await this.attempt(failed, async () => {
      const at = { projectId, stage };
      // O "Tentar de novo" de uma etapa que já saiu da tela não lê nada.
      if (!this.onScreen(at)) return;
      await this.read(at);
      if (this.onScreen(at) && !this.thread()?.activeRun) this.draft.set(null);
    });
  }

  /** As skills e o provedor padrão de cada etapa. */
  private loadCatalogs(): Promise<unknown> {
    const { workflow } = this.api;
    this.catalogsLoad ??= Promise.all([
      workflow.skills().then((skills) => this.skills.set(skills)),
      workflow.getSettings().then((settings) => this.settings.set(settings)),
    ])
      .then(() => this.catalogs.set(true))
      .catch((error: unknown) => {
        this.catalogsLoad = null;
        throw error;
      });
    return this.catalogsLoad;
  }

  private loadProviders(): Promise<void> {
    this.providersLoad ??= this.api.workflow
      .providers()
      .then((providers) => this.providers.set(providers))
      .catch((error: unknown) => {
        this.providersLoad = null;
        throw error;
      });
    return this.providersLoad;
  }

  private providersFailure(): Omit<Failure, 'detail'> {
    const retry = () => this.attempt(this.providersFailure(), () => this.loadProviders());
    return { title: 'Não deu para consultar os provedores', hint: '', retry };
  }

  private fail(failed: Omit<Failure, 'detail'>, error: unknown): void {
    this.localFailure.set({ ...failed, detail: errorMessage(error) });
  }

  /** Roda a ação; se ela falhar, a conversa mostra o que falhou e como repetir. */
  private async attempt(failed: Omit<Failure, 'detail'>, action: () => Promise<unknown>): Promise<void> {
    const key = destinationKey(this.destination());
    this.localFailure.set(null);
    try {
      await action();
    } catch (error) {
      if (key === destinationKey(this.destination())) this.fail(failed, error);
    }
  }
}
