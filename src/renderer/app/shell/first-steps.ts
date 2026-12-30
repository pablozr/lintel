import { Component, computed, inject, input, signal } from '@angular/core';
import type { ProviderId } from '../../../shared/contracts';
import { downloadSize, FirstSteps, suggestedProvider, terminalSteps } from '../core/first-steps';
import { errorMessage } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';

const COPIED_MS = 1500;

/** Os três passos até a primeira ata, na tela inicial. Cada um mostra só o que falta fazer nele. */
@Component({
  selector: 'app-first-steps',
  host: { '(window:focus)': 'recheck()' },
  template: `
    <section aria-label="Primeiros passos" data-testid="first-steps">
      <header>
        <h2>Primeiros passos</h2>
        <button class="btn btn-ghost" data-testid="steps-dismiss" (click)="steps.dismiss()">Dispensar</button>
      </header>
      <ol>
        <li data-testid="step-ai" [attr.data-state]="ai()">
          <span class="marca" [class.feito]="ai() === 'feito'">
            @if (ai() === 'feito') {
              <svg class="icon" viewBox="0 0 24 24" aria-label="Feito"><path [attr.d]="icons.check" /></svg>
            } @else {
              1
            }
          </span>
          <div class="texto">
            <b>Conectar uma IA</b>
            @if (steps.connected(); as p) {
              <span>{{ p.label }} conectado. Dá para trocar nas configurações.</span>
            } @else if (steps.providers()) {
              <span>O Lintel usa a sua assinatura pelo programa oficial. Escolha uma:</span>
              <div class="seg" role="group" aria-label="IA">
                @for (p of steps.providers(); track p.id) {
                  <button [attr.aria-pressed]="p.id === selected()?.id" (click)="chosen.set(p.id)">{{ p.label }}</button>
                }
              </div>
              @for (c of commands(); track c.command) {
                <span class="comando">
                  <span class="rotulo">{{ c.label }}</span>
                  <code class="mono">{{ c.command }}</code>
                  <button class="btn btn-ghost icone" [title]="copied() === c.command ? 'Copiado' : 'Copiar'" data-testid="copy-command" (click)="copy(c.command)">
                    <svg viewBox="0 0 24 24"><path [attr.d]="copied() === c.command ? icons.check : icons.copy" /></svg>
                  </button>
                </span>
              }
              <span class="dica">{{ hint() }}</span>
            } @else {
              <span>Conferindo o que já está instalado…</span>
            }
          </div>
          @if (ai() === 'falta') {
            <button class="btn" data-testid="step-ai-check" [disabled]="steps.checking()" (click)="steps.check()">
              {{ steps.checking() ? 'Conferindo…' : 'Conferir de novo' }}
            </button>
          }
        </li>
        <li data-testid="step-models" [attr.data-state]="steps.models()?.state ?? 'conferindo'">
          <span class="marca" [class.feito]="steps.models()?.state === 'prontos'">
            @if (steps.models()?.state === 'prontos') {
              <svg class="icon" viewBox="0 0 24 24" aria-label="Feito"><path [attr.d]="icons.check" /></svg>
            } @else {
              2
            }
          </span>
          <div class="texto">
            <b>Baixar os modelos de voz</b>
            @switch (steps.models()?.state) {
              @case ('prontos') {
                <span>Prontos. A transcrição roda neste computador.</span>
              }
              @case ('baixando') {
                <span aria-live="off">{{ percent() }}% de {{ size() }}. Pode usar o app enquanto baixa.</span>
                <span class="barra-progresso" role="progressbar" aria-label="Download dos modelos" [attr.aria-valuenow]="percent()">
                  <i [style.width.%]="percent()"></i>
                </span>
              }
              @case ('falhou') {
                <span class="falha" role="alert">{{ steps.models()?.error }}</span>
              }
              @default {
                <span>{{ steps.models() ? 'São ' + size() + ', uma vez só.' : '' }} A transcrição roda neste computador, sem enviar o áudio.</span>
              }
            }
          </div>
          @if (steps.models()?.state === 'faltam' || steps.models()?.state === 'falhou') {
            <button class="btn" data-testid="step-models-download" (click)="steps.download()">
              {{ steps.models()?.state === 'falhou' ? 'Tentar de novo' : 'Baixar' }}
            </button>
          }
        </li>
        <li data-testid="step-example" [attr.data-state]="steps.hasProject() ? 'feito' : 'falta'">
          <span class="marca" [class.feito]="steps.hasProject()">
            @if (steps.hasProject()) {
              <svg class="icon" viewBox="0 0 24 24" aria-label="Feito"><path [attr.d]="icons.check" /></svg>
            } @else {
              3
            }
          </span>
          <div class="texto">
            <b>Gerar a primeira ata</b>
            <span>{{ exampleText() }}</span>
          </div>
          @if (!steps.hasProject()) {
            <button class="btn" data-testid="step-example-open" [disabled]="gitMissing() || steps.opening()" (click)="steps.openExample()">
              {{ steps.opening() ? 'Abrindo…' : 'Abrir o exemplo' }}
            </button>
          }
        </li>
      </ol>
    </section>
  `,
  styles: `
    :host {
      display: block;
      max-width: 720px;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: var(--space-2);
    }
    header .btn {
      margin-right: -8px;
    }
    h2 {
      margin: 0;
      font: 600 13px/18px var(--font-sans);
    }
    ol {
      margin: 0;
      padding: 0;
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--surface);
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 28px minmax(0, 1fr) auto;
      gap: var(--space-4);
      padding: 18px;
      border-top: 1px solid var(--hair);
      font: var(--font-ui);
      color: var(--text-muted);
    }
    li:first-child {
      border-top: 0;
    }
    li > .btn {
      align-self: center;
    }
    /* Com os comandos do terminal, o passo fica alto: o botão sobe para junto do título. */
    li[data-testid='step-ai'] > .btn {
      align-self: start;
    }
    .marca {
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--hover);
      font: 600 13px/1 var(--font-sans);
      color: var(--text);
    }
    .marca.feito {
      color: var(--success);
    }
    .texto {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      min-width: 0;
    }
    b {
      font: 600 14.5px/21px var(--font-sans);
      color: var(--text);
    }
    li:has(.marca.feito) b {
      font-weight: 500;
      color: var(--text-muted);
    }
    .seg {
      margin: var(--space-2) 0 var(--space-1);
    }
    /* O rótulo em cima: ao lado, o comando de instalar quebrava no meio. */
    .comando {
      display: grid;
      grid-template-columns: minmax(0, max-content) auto;
      align-items: center;
      column-gap: var(--space-2);
      margin-top: var(--space-2);
    }
    .rotulo {
      grid-column: 1 / -1;
      font: var(--font-caption);
    }
    code {
      overflow-wrap: anywhere;
      color: var(--text);
      user-select: text;
    }
    .dica {
      margin-top: var(--space-1);
      max-width: 68ch;
      font: var(--font-caption);
    }
    .falha {
      color: var(--danger);
    }
    .barra-progresso {
      width: min(320px, 100%);
      height: 4px;
      margin-top: 6px;
      overflow: hidden;
      border-radius: 2px;
      background: var(--selected);
    }
    .barra-progresso i {
      display: block;
      height: 100%;
      background: var(--accent);
    }
  `,
})
export class FirstStepsView {
  protected readonly steps = inject(FirstSteps);
  private readonly ws = inject(Workspace);
  protected readonly icons = icons;
  /** Sem o git não dá para criar o projeto do exemplo. */
  readonly gitMissing = input(false);

  protected readonly chosen = signal<ProviderId | null>(null);
  protected readonly copied = signal<string | null>(null);
  protected readonly selected = computed(() => suggestedProvider(this.steps.providers() ?? [], this.chosen()));
  protected readonly commands = computed(() => {
    const provider = this.selected();
    return provider ? terminalSteps(provider) : [];
  });
  protected readonly ai = computed(() => (this.steps.connected() ? 'feito' : this.steps.providers() ? 'falta' : 'conferindo'));
  protected readonly hint = computed(() =>
    this.selected()?.installed
      ? 'Rode no PowerShell e volte para cá: o Lintel confere sozinho. Para usar uma chave de API, veja as configurações.'
      : 'Rode no PowerShell. Depois de instalar, abra uma janela nova dele para entrar. Ao voltar para cá, o Lintel confere sozinho.',
  );
  protected readonly percent = computed(() => Math.round((this.steps.models()?.progress ?? 0) * 100));
  protected readonly size = computed(() => downloadSize(this.steps.models()?.missingBytes ?? 0));
  protected readonly exampleText = computed(() => {
    if (this.steps.hasProject()) return 'Abra um projeto e peça a ata na etapa Ata.';
    if (this.gitMissing()) return 'Instale o Git antes: é nele que o projeto fica guardado.';
    return 'Uma reunião de exemplo já transcrita, para ver o caminho antes de gravar a sua.';
  });

  /** A pessoa volta do terminal: confere sem pedir clique. */
  protected recheck(): void {
    if (this.ai() === 'falta') void this.steps.check();
  }

  protected async copy(command: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(command);
      this.copied.set(command);
      setTimeout(() => this.copied.set(null), COPIED_MS);
    } catch (error) {
      this.ws.error.set(`Não deu para copiar: ${errorMessage(error)}`);
    }
  }
}
