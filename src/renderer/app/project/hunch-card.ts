import { afterNextRender, Component, computed, effect, ElementRef, inject, Injector, input, signal, untracked, viewChild } from '@angular/core';
import type { HunchRound } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Workspace } from '../core/workspace';

/**
 * O palpite privado na espera da arquitetura (ADR-0054): uma pergunta por vez. É um convite: o que
 * falhar, demorar ou for pulado some sem aviso, e o foco fica onde a pessoa estava. O segundo clique
 * de um clique duplo (`detail` > 1) não responde a pergunta seguinte.
 */
@Component({
  selector: 'app-hunch-card',
  template: `
    <p class="so-leitor" role="status" data-testid="hunch-notice">{{ notice() }}</p>
    @if (current(); as hunch) {
      <div class="cartao" role="group" tabindex="-1" aria-labelledby="palpite-pergunta" aria-describedby="palpite-nota" data-testid="hunch" #card>
        <p class="caption" id="palpite-nota">Seu palpite, antes do arquiteto. Só você vê, e fica neste computador.</p>
        <p class="pergunta" id="palpite-pergunta" data-testid="hunch-question">{{ hunch.question }}</p>
        <div class="opcoes">
          @for (option of hunch.options; track option) {
            <button class="btn opcao" data-testid="hunch-option" (click)="$event.detail > 1 || answer(option)">{{ option }}</button>
          }
          <button class="btn btn-ghost opcao" data-testid="hunch-unsure" (click)="$event.detail > 1 || answer(null)">Não sei</button>
        </div>
        <div class="saidas">
          <button class="btn btn-ghost" data-testid="hunch-mute" (click)="mute()">Não perguntar neste projeto</button>
          <button class="btn btn-ghost" data-testid="hunch-skip" (click)="skip()">Pular</button>
        </div>
      </div>
    }
  `,
  styles: `
    .cartao {
      max-width: 520px;
      margin: var(--space-2) auto 0;
      padding: var(--space-4) var(--space-4) var(--space-2);
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--raised);
      box-shadow: var(--shadow-low);
      animation: surgir 180ms var(--motion-easing);
    }
    :host {
      display: block;
      flex: none;
      padding: 0 var(--space-6);
    }
    /* Sem a doca embaixo, o respiro do fim da janela é do cartão. */
    :host(:last-child) .cartao {
      margin-bottom: var(--space-4);
    }
    p {
      margin: 0;
    }
    .so-leitor {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .pergunta {
      margin: var(--space-1) 0 var(--space-3);
      font: 500 14px/20px var(--font-sans);
      overflow-wrap: anywhere;
    }
    .opcoes,
    .saidas {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .opcao {
      height: auto;
      min-height: 32px;
      padding-block: 6px;
      text-align: left;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .saidas {
      justify-content: space-between;
      margin: var(--space-3) calc(-1 * var(--space-2)) 0;
      padding-top: var(--space-2);
      border-top: 1px solid var(--hair);
    }
  `,
})
export class HunchCard {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly card = viewChild<ElementRef<HTMLElement>>('card');

  readonly projectId = input.required<string>();
  /** A geração em curso, ou null. */
  readonly runId = input.required<string | null>();

  private readonly round = signal<HunchRound | null>(null);
  protected readonly current = computed(() => this.round()?.open[0] ?? null);
  /** Igual em todas as perguntas: o leitor de tela fala uma vez, quando o cartão aparece. */
  protected readonly notice = computed(() => (this.current() ? 'Há uma pergunta opcional sobre a arquitetura. Responder não é preciso.' : ''));
  /** Não desabilita os botões: o navegador tiraria o foco do que foi apertado. */
  private busy = false;

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const runId = this.runId();
      untracked(() => {
        this.show(null);
        if (runId) void this.load(projectId, runId);
      });
    });
  }

  private async load(projectId: string, runId: string): Promise<void> {
    const round = await this.api.hunch.ask(projectId).catch(() => null);
    // A resposta pode chegar com outro projeto na tela, ou depois da arquitetura.
    if (round?.runId === runId && this.runId() === runId) this.show(round);
  }

  protected answer(choice: string | null): Promise<void> {
    return this.act(({ runId, open }) => this.api.hunch.answer(runId, open[0]!.question, choice));
  }

  protected skip(): Promise<void> {
    return this.act(({ runId }) => this.api.hunch.skip(runId));
  }

  protected mute(): Promise<void> {
    const projectId = this.projectId();
    return this.act(() => this.api.hunch.mute(projectId));
  }

  private async act(action: (round: HunchRound) => Promise<HunchRound | null | void>): Promise<void> {
    const round = this.round();
    if (!round || this.busy) return;
    this.busy = true;
    let next: HunchRound | null = null;
    await this.ws.run(async () => void (next = (await action(round)) ?? null));
    this.busy = false;
    if (this.round() === round) this.show(next);
  }

  private show(round: HunchRound | null): void {
    const focused = this.host.nativeElement.contains(document.activeElement);
    this.round.set(round);
    // O botão apertado sai da tela: sem isto, quem usa teclado voltaria ao começo da janela.
    if (focused)
      afterNextRender(() => (this.card()?.nativeElement ?? document.querySelector<HTMLElement>('.trilho [aria-current]'))?.focus(), { injector: this.injector });
  }
}
