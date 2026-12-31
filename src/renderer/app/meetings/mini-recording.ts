import { Component, computed, inject, signal } from '@angular/core';
import type { MiniState } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { icons } from '../core/icons';
import { clock, meter } from './recorder';

/**
 * A raiz da mini janela (`#mini`). Não injeta o `Recorder` nem nada da tela principal: só mostra o
 * que chega e pede o resto à janela principal.
 */
@Component({
  selector: 'app-root',
  template: `
    <header class="arrastar">
      <span class="ponto" aria-hidden="true"></span>
      <span class="tempo mono" data-testid="mini-timer">{{ clock(state()?.elapsed ?? 0) }}</span>
      <span class="caption projeto">{{ state()?.project }}</span>
      <button class="btn btn-ghost icone" data-testid="mini-show" title="Abrir o Lintel" aria-label="Abrir o Lintel" (click)="showMain()">
        <svg viewBox="0 0 24 24"><path [attr.d]="icons.client" /></svg>
      </button>
      <button class="btn btn-ghost icone" data-testid="mini-close" title="Fechar (a gravação continua)" aria-label="Fechar a mini janela; a gravação continua" (click)="close()">
        <svg viewBox="0 0 24 24"><path [attr.d]="icons.x" /></svg>
      </button>
    </header>
    <!-- Com a falha e o aviso juntos, os níveis (já parados) dão lugar à segunda linha. -->
    @if (messages().length < 2) {
      <div class="niveis">
        <span class="caption">Mic</span>
        <span class="barra" data-testid="mini-mic"><span [style.transform]="'scaleX(' + level(state()?.mic) / 100 + ')'"></span></span>
        <span class="caption">Sistema</span>
        <span class="barra" data-testid="mini-system"><span [style.transform]="'scaleX(' + level(state()?.sistema) / 100 + ')'"></span></span>
      </div>
    }
    <div class="linha">
      <input
        #field
        class="input"
        data-testid="mini-note"
        aria-label="Nota da reunião"
        placeholder="Anotar (Enter)"
        autocomplete="off"
        (input)="draft.set(field.value)"
        (keydown.enter)="addNote(field)"
      />
      <button class="btn" data-testid="mini-stop" aria-label="Parar a gravação" [disabled]="!state() || state()?.stopping" (click)="stop(field)">
        <svg viewBox="0 0 24 24"><path [attr.d]="icons.stop" /></svg>
        {{ state()?.stopping ? 'Parando…' : 'Parar' }}
      </button>
    </div>
    <div role="status" data-testid="mini-status">
      @for (message of messages(); track message.text) {
        <p class="caption" [class.falha]="message.failed" [title]="message.text">{{ message.text }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      height: 100%;
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--border-strong);
      background: var(--surface);
    }
    header,
    .niveis,
    .linha {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    .ponto {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--danger);
    }
    .tempo {
      font-size: 16px;
      font-variant-numeric: tabular-nums;
    }
    .projeto {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .barra {
      flex: 1;
      height: 4px;
      overflow: hidden;
      border-radius: var(--radius-sm);
      background: var(--selected);
    }
    .barra span {
      display: block;
      height: 100%;
      background: var(--text-muted);
      transform-origin: left;
      transition: transform var(--motion-fast) linear;
    }
    .input {
      flex: 1;
      min-width: 0;
    }
    p {
      margin: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .falha {
      color: var(--danger);
    }
  `,
})
export class MiniRecording {
  private readonly api = inject(LINTEL_API);
  protected readonly icons = icons;
  protected readonly clock = clock;
  protected readonly state = signal<MiniState | null>(null);
  protected readonly status = signal('');
  /** Fica na tela mesmo depois do fim: em chamada, a janela principal não está à vista. */
  protected readonly error = signal<string | null>(null);
  /** A falha da gravação não esconde o que houve com a nota. */
  protected readonly messages = computed(() =>
    [{ text: this.error(), failed: true }, { text: this.status(), failed: false }].filter((m) => !!m.text),
  );
  /** O que está no campo e ainda não virou nota. */
  protected readonly draft = signal('');
  private sent: { notes: number; at: number; field: HTMLInputElement; text: string } | null = null;

  constructor() {
    this.api.mini.onState((state) => this.apply(state));
    void this.api.mini.current().then((state) => {
      if (state !== undefined && !this.state()) this.apply(state);
    });
  }

  protected level(peak = 0): number {
    return meter(peak);
  }

  protected addNote(field: HTMLInputElement): void {
    const text = field.value.trim();
    const state = this.state();
    if (!text || this.sent) return;
    if (!state || state.stopping) {
      this.status.set('A gravação está parando: esta nota não entrou.');
      return;
    }
    this.sent = { notes: state.notes, at: state.elapsed, field, text: field.value };
    void this.api.mini.command({ type: 'nota', text });
  }

  /** O que estava digitado entra como nota antes de parar. */
  protected stop(field: HTMLInputElement): void {
    this.addNote(field);
    void this.api.mini.command({ type: 'parar' });
  }

  protected showMain(): void {
    void this.api.mini.command({ type: 'mostrar' });
  }

  protected close(): void {
    void this.api.mini.close();
  }

  private apply(state: MiniState | null): void {
    // A nota só sai do campo quando a janela principal confirma que ela entrou.
    if (state && this.sent && state.notes > this.sent.notes) {
      if (this.sent.field.value === this.sent.text) {
        this.sent.field.value = '';
        this.draft.set('');
      }
      this.status.set(`Nota gravada em ${clock(this.sent.at)}.`);
      this.sent = null;
    } else if (this.sent && (!state || state.stopping)) {
      this.status.set('A gravação está parando: esta nota não entrou.');
      this.sent = null;
    }
    this.state.set(state);
    if (state) {
      this.error.set(state.error);
      return;
    }
    if (!this.draft().trim()) {
      if (!this.error()) this.close();
    } else this.status.set('Terminou sem esta nota. Copie antes de fechar.');
  }
}
