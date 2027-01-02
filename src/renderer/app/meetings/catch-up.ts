import { afterNextRender, Component, computed, ElementRef, inject, Injectable, Injector, signal, viewChild } from '@angular/core';
import type { CatchUp, ProviderId, ProviderStatus } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage } from '../core/format';
import { Models } from '../core/models';
import { ConsentDialog } from '../project/consent-dialog';
import { clock, Recorder } from './recorder';

const NAMES: Record<ProviderId, string> = { claude: 'Claude', codex: 'Codex', opencode: 'OpenCode' };
/** Gravando há este tempo sem nenhum texto, o motivo já pode ser outro que não o silêncio. */
const NO_TEXT_AFTER_S = 30;
/**
 * Depois de a resposta tirar o "Cancelar" da tela, por quanto tempo o botão não pede: quem clicava
 * ainda mirava o outro rótulo. É o intervalo de duplo clique que o Chromium usa para o mesmo fim.
 */
const SWITCH_GUARD_MS = 500;

/** Quanto texto há: muda com fala nova e com fala que cresceu, seja qual for o tempo dela. */
const sizeOf = (lines: readonly { text: string }[]) => lines.reduce((sum, line) => sum + line.text.length, 0);

/**
 * O "O que perdi?" (ADR-0053): manda o texto ao vivo ao provedor só no clique, e guarda a resposta só
 * na memória. Fica fora do componente para a pessoa poder trocar de etapa e voltar.
 */
@Injectable({ providedIn: 'root' })
export class CatchUps {
  private readonly api = inject(LINTEL_API);
  private readonly rec = inject(Recorder);
  private readonly models = inject(Models);

  readonly provider = signal<ProviderId>('claude');
  /** Quem recebeu o último pedido. */
  readonly askedTo = signal<ProviderId>('claude');
  readonly result = signal<CatchUp | null>(null);
  readonly error = signal<string | null>(null);
  readonly consentFor = signal<ProviderStatus | null>(null);
  /** O segundo da gravação em que o pedido saiu, ou null se não há um. */
  readonly askedAt = signal<number | null>(null);
  /** Até onde ia o resumo anterior ao que está na tela: o que vem depois é novidade. */
  readonly since = signal<number | null>(null);
  /** Quem fez o resumo que está na tela: um pedido posterior pode ir a outro. */
  readonly author = signal<ProviderId>('claude');
  /** O segundo da gravação em que saíram as falas do resumo que está na tela. */
  readonly upTo = signal(0);
  readonly lines = computed(() => this.rec.draft().filter((line) => line.text.trim()));
  /** Nenhuma fala firme chegou depois do resumo que está na tela. */
  readonly upToDate = computed(() => this.result() !== null && sizeOf(this.lines()) === this.sentSize());
  private readonly sentSize = signal(0);
  private read: number | null = null;
  private statuses: Promise<ProviderStatus[]> | null = null;
  private meetingId: string | null = null;
  /** O pedido em curso. Uma resposta de outro não entra na tela. */
  private current = 0;
  /** Quando o último pedido terminou sozinho, no relógio de `performance.now()`. Cancelar não conta. */
  endedAt = -Infinity;

  constructor() {
    // Direto do gravador, não de um `effect`: minimizado, o Angular pode atrasar, e a parada não espera.
    this.meetingId = this.recording();
    this.rec.onChange(() => {
      const id = this.recording();
      if (id === this.meetingId) return;
      this.meetingId = id;
      this.reset();
    });
    // Fechar ou recarregar a janela não deixa o provedor trabalhando sozinho. (Nos testes não há janela.)
    globalThis.addEventListener?.('pagehide', () => this.cancel());
  }

  private recording(): string | null {
    return this.rec.state() === 'gravando' ? (this.rec.meeting()?.id ?? null) : null;
  }

  /** O provedor escolhido para a Ata, que é quem leria esta conversa depois. */
  async loadProvider(): Promise<void> {
    const settings = await this.api.workflow.getSettings().catch(() => null);
    if (settings) this.provider.set(settings.stageProviders.ata ?? settings.defaultProvider);
  }

  /** Adianta, quando a pessoa chega ao botão, o que o clique teria de esperar. Não envia nada. */
  async prepare(): Promise<void> {
    await this.loadProvider();
    void this.checkProviders().catch(() => undefined);
    void this.models.load(this.provider());
  }

  /** Consultar abre os três CLIs e leva segundos: uma vez basta, porque o main confere o consentimento a cada pedido. */
  private checkProviders(accepted: ProviderId | null = null): Promise<ProviderStatus[]> {
    if (this.statuses && !accepted) return this.statuses;
    const check = accepted ? this.api.workflow.acceptConsent(accepted) : this.api.workflow.providers();
    this.statuses = check;
    check.catch(() => {
      if (this.statuses === check) this.statuses = null;
    });
    return check;
  }

  /** `accepted`: o provedor cujo aviso a pessoa acabou de aceitar. */
  async ask(accepted: ProviderId | null = null): Promise<void> {
    const projectId = this.rec.projectId();
    if (this.askedAt() !== null || this.rec.state() !== 'gravando' || !projectId || !this.lines().length) return;
    const request = ++this.current;
    const stale = () => request !== this.current;
    this.error.set(null);
    this.consentFor.set(null);
    this.askedAt.set(this.rec.elapsed());
    try {
      if (!accepted) await this.loadProvider();
      const provider = accepted ?? this.provider();
      if (stale()) return;
      this.askedTo.set(provider);
      const status = (await this.checkProviders(accepted)).find((p) => p.id === provider);
      if (stale()) return;
      if (status && !status.consentAcceptedAt) {
        this.statuses = null; // A pessoa pode aceitar em outra tela.
        return void this.consentFor.set(status);
      }
      await this.models.load(provider);
      if (stale()) return;
      const { model } = this.models.choice(provider);
      // O raciocínio mais leve do modelo escolhido: quem está na reunião não pode esperar.
      const effort = this.models.option(provider, model)?.efforts[0] ?? null;
      const lines = this.lines().map(({ at, track, text }) => ({ at, track, text }));
      const since = this.read;
      const size = sizeOf(lines);
      const upTo = this.rec.elapsed();
      const result = await this.api.workflow.catchUp({ projectId, provider, model, effort, lines, since });
      if (stale()) return;
      this.result.set(result);
      this.sentSize.set(size);
      this.upTo.set(upTo);
      this.author.set(provider);
      this.since.set(since);
      this.read = result.until;
    } catch (error) {
      if (!stale()) this.error.set(errorMessage(error));
    } finally {
      if (!stale()) {
        this.endedAt = performance.now();
        this.askedAt.set(null);
      }
    }
  }

  cancel(): void {
    if (this.askedAt() === null) return;
    this.current++;
    this.askedAt.set(null);
    void this.api.workflow.cancelCatchUp().catch(() => undefined);
  }

  close(): void {
    this.result.set(null);
    this.error.set(null);
  }

  private reset(): void {
    this.cancel();
    this.close();
    this.consentFor.set(null);
    this.since.set(null);
    this.read = null;
  }
}

/** O cartão do "O que perdi?" na tela da gravação. */
@Component({
  selector: 'app-catch-up',
  imports: [ConsentDialog],
  host: {
    'data-testid': 'catch-up',
    '(pointerenter)': 'catchUps.prepare()',
    '(focusin)': 'catchUps.prepare()',
    '(keydown)': 'holdKey($event)',
    '(keyup)': 'releaseKey($event)',
    '(pointerdown)': 'startPress()',
  },
  template: `
    <div class="linha">
      <!-- Um botão só, e aria-disabled em vez de disabled: quem usa o teclado não perde o foco a cada troca. -->
      <button
        #main
        class="btn"
        aria-describedby="catch-up-hint"
        [attr.data-testid]="waiting() === null ? 'catch-up-ask' : 'catch-up-cancel'"
        [attr.aria-disabled]="waiting() === null && !ready()"
        (click)="press($event.detail)"
      >
        {{ waiting() === null ? 'O que perdi?' : 'Cancelar' }}
      </button>
      <span class="dica" id="catch-up-hint" data-testid="catch-up-hint">{{ hint() }}</span>
    </div>

    <div aria-live="polite">
      @if (catchUps.error(); as error) {
        <div class="cartao" data-testid="catch-up-error">
          <p><b>{{ asked() }} não fez o resumo</b></p>
          <p class="apoio">{{ error }} A gravação continua.</p>
          <button class="btn" data-testid="catch-up-retry" (click)="catchUps.ask(); refocus()">Tentar de novo</button>
        </div>
      }
      @if (catchUps.result(); as result) {
        <section class="cartao" data-testid="catch-up-result" aria-label="Resumo até agora" [class.antigo]="waiting() !== null">
          <header>
            <h4>Até <span class="mono">{{ clock(catchUps.upTo()) }}</span></h4>
            <button class="btn btn-ghost" data-testid="catch-up-close" (click)="catchUps.close(); refocus()">Fechar</button>
          </header>
          @if (result.summary) {
            <p>{{ result.summary }}</p>
          }
          @for (group of groups(); track group.fresh) {
            @if (group.fresh) {
              <p class="novo" data-testid="catch-up-fresh">Depois do último resumo</p>
            }
            <ul>
              @for (point of group.points; track $index) {
                <li>
                  <span class="mono tempo">{{ point.at === null ? '' : clock(point.at) }}</span>
                  <span>
                    {{ point.text }}
                    @if (point.at === null) {
                      <span class="apoio">(sem tempo conferido)</span>
                    }
                  </span>
                </li>
              }
            </ul>
          }
          <p class="apoio rodape">Feito por {{ author() }} sobre o rascunho, pode ter erros. Some quando a gravação parar e não entra na ata.</p>
        </section>
      }
    </div>

    @if (catchUps.consentFor(); as status) {
      <app-consent-dialog [provider]="status" (accepted)="catchUps.ask(status.id); refocus()" (cancelled)="catchUps.consentFor.set(null); refocus()" />
    }
  `,
  styles: `
    :host {
      display: block;
      margin-top: var(--space-6);
    }
    .linha {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
    }
    .dica,
    .apoio {
      color: var(--text-subtle);
      font: var(--font-caption);
    }
    .dica {
      flex: 1 1 200px;
      font-variant-numeric: tabular-nums;
    }
    .cartao {
      display: grid;
      gap: var(--space-3);
      margin-top: var(--space-3);
      padding: var(--space-4);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--raised);
      font: var(--font-body);
      overflow-wrap: anywhere;
      animation: chegar var(--motion-base) var(--motion-easing);
    }
    .cartao .btn {
      justify-self: start;
    }
    .antigo {
      color: var(--text-muted);
    }
    .btn[aria-disabled='true'] {
      border-color: var(--border);
      color: var(--text-subtle);
      cursor: default;
      transform: none;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    h4,
    p,
    ul {
      margin: 0;
    }
    h4 {
      font: var(--font-ui);
      font-weight: 600;
    }
    ul {
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 56px 1fr;
      padding: var(--space-2) 0;
      border-top: 1px solid var(--hair);
    }
    .tempo {
      color: var(--text-subtle);
      font-variant-numeric: tabular-nums;
    }
    .novo {
      font: var(--font-caption);
      font-weight: 600;
    }
    @keyframes chegar {
      from {
        opacity: 0;
        transform: translateY(4px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .cartao {
        animation: none;
      }
    }
  `,
})
export class CatchUpCard {
  protected readonly catchUps = inject(CatchUps);
  private readonly rec = inject(Recorder);
  protected readonly clock = clock;
  protected readonly asked = computed(() => NAMES[this.catchUps.askedTo()]);
  protected readonly author = computed(() => NAMES[this.catchUps.author()]);
  /** Há quantos segundos o pedido saiu, pelo relógio da gravação. */
  protected readonly waiting = computed(() => {
    const at = this.catchUps.askedAt();
    return at === null ? null : Math.max(0, Math.floor(this.rec.elapsed() - at));
  });
  protected readonly ready = computed(
    () => this.rec.state() === 'gravando' && this.catchUps.lines().length > 0 && !this.catchUps.upToDate(),
  );
  protected readonly hint = computed(() => {
    const waiting = this.waiting();
    if (waiting !== null) return `${this.asked()} está resumindo… ${waiting} s`;
    if (!this.catchUps.lines().length)
      return this.rec.elapsed() < NO_TEXT_AFTER_S
        ? 'Ainda não há o que resumir.'
        : 'Ainda não há o que resumir: nenhum texto ao vivo chegou. Ou ninguém falou, ou ele não está disponível neste computador.';
    if (this.catchUps.upToDate()) return 'Nada foi dito depois deste resumo.';
    return `Envia ao ${NAMES[this.catchUps.provider()]} o texto ao vivo até aqui. Só você vê o resumo.`;
  });
  /** Os pontos em ordem, com os que vieram depois do último resumo à parte. */
  protected readonly groups = computed(() => {
    const points = this.catchUps.result()?.points ?? [];
    const since = this.catchUps.since();
    const isFresh = (at: number | null) => since !== null && at !== null && at > since;
    return [false, true].map((fresh) => ({ fresh, points: points.filter((p) => isFresh(p.at) === fresh) })).filter((g) => g.points.length);
  });

  private readonly injector = inject(Injector);
  private readonly main = viewChild<ElementRef<HTMLButtonElement>>('main');
  private spaceOn: EventTarget | null = null;
  /** O aperto começou com "Cancelar" na tela: o clique dele nunca vira pedido. */
  private aimedAtCancel = false;

  constructor() {
    void this.catchUps.loadProvider();
  }

  /** O mouse, o dedo ou a tecla desceu: vale o que o botão mostrava aqui, não o que mostra ao soltar. */
  protected startPress(): void {
    this.aimedAtCancel = this.waiting() !== null;
  }

  /** `clicks`: 2 no segundo toque de um duplo clique, que não pode virar outro envio. Cancelar vale sempre. */
  protected press(clicks: number): void {
    const aimedAtCancel = this.aimedAtCancel;
    this.aimedAtCancel = false;
    if (this.waiting() !== null) return this.catchUps.cancel();
    // A resposta pode trocar o rótulo entre a intenção e o clique: esse clique não pede de novo.
    if (aimedAtCancel || performance.now() - this.catchUps.endedAt < SWITCH_GUARD_MS) return;
    if (this.ready() && clicks < 2) void this.catchUps.ask();
  }

  /** A tecla segurada vale um toque: o foco muda de botão, e a repetição acionaria o outro, enviando ou cancelando. */
  protected holdKey(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (event.repeat) return event.preventDefault();
    this.startPress();
    if (event.key === ' ') this.spaceOn = event.target;
  }

  /** O Espaço aciona ao soltar: só vale no botão em que foi apertado. */
  protected releaseKey(event: KeyboardEvent): void {
    if (event.key !== ' ') return;
    if (event.target !== this.spaceOn) event.preventDefault();
    this.spaceOn = null;
  }

  /** O botão clicado vai sumir: o foco volta para o que fica. */
  protected refocus(): void {
    afterNextRender(() => this.main()?.nativeElement.focus(), { injector: this.injector });
  }
}
