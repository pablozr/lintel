import { Component, computed, type ElementRef, effect, inject, input, output, signal, viewChild } from '@angular/core';
import type { AudioRetention } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage, meetingName } from '../core/format';
import { clock } from './recorder';

const OPTIONS = [30, 90, 180, 365];

/** O prazo do áudio do projeto e a confirmação do que já venceu (ADR-0032). Nada é apagado sem o botão. */
@Component({
  selector: 'app-audio-retention-dialog',
  template: `
    <dialog #dialog class="dialogo" data-testid="retention-dialog" aria-labelledby="prazo-titulo" (cancel)="$event.preventDefault(); close()">
      <h2 class="titulo" id="prazo-titulo">Prazo do áudio</h2>
      <label class="campo">
        <span>Propor apagar o áudio</span>
        <select class="input" data-testid="retention-days" [disabled]="busy()" (change)="setDays($any($event.target).value)">
          <option value="" [selected]="!retention().days">Nunca</option>
          @for (days of options(); track days) {
            <option [value]="days" [selected]="retention().days === days">Depois de {{ days }} {{ days === 1 ? 'dia' : 'dias' }}</option>
          }
        </select>
      </label>
      @if (retention().expired.length) {
        <p>Já passaram do prazo:</p>
        <ul class="lista" data-testid="retention-expired">
          @for (m of retention().expired; track m.id) {
            <li><span>{{ name(m.id) }}</span><span class="tempo">{{ clock(m.durationSec) }}</span></li>
          }
        </ul>
        <p class="atencao">Sem o áudio, não dá para ouvir a reunião nem refazer a transcrição. O texto e as notas ficam.</p>
      } @else if (retention().days) {
        <p>Nenhum áudio passou do prazo. Quando passar, o app mostra a lista e pede sua confirmação.</p>
      }
      @if (retention().days) {
        <p>Reunião sem transcrição pronta nunca entra na lista.</p>
      }
      @if (error(); as message) {
        <p class="erro" role="alert">{{ message }}</p>
      }
      <div class="acoes">
        <button class="btn" data-testid="retention-close" [disabled]="busy()" (click)="close()">Fechar</button>
        @if (retention().expired.length; as n) {
          <button class="btn" data-testid="retention-delete" [disabled]="busy()" (click)="deleteExpired()">
            {{ n === 1 ? 'Apagar 1 áudio' : 'Apagar ' + n + ' áudios' }}
          </button>
        }
      </div>
    </dialog>
  `,
  styles: `
    .dialogo {
      width: 440px;
      max-width: calc(100vw - 64px);
      padding: var(--space-6);
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--raised);
      color: var(--text);
      box-shadow: var(--shadow-float);
    }
    .dialogo:focus-visible {
      outline: 0;
    }
    .dialogo::backdrop {
      background: var(--scrim);
    }
    .titulo {
      margin: 0 0 var(--space-4);
      font-size: 17px;
      line-height: 24px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    .campo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      margin-bottom: var(--space-4);
    }
    .campo .input {
      width: auto;
    }
    p:not(.erro) {
      margin: 0 0 var(--space-2);
      color: var(--text-muted);
    }
    .lista {
      max-height: 200px;
      margin: 0 0 var(--space-3);
      padding: 0;
      overflow-y: auto;
      list-style: none;
    }
    .lista li {
      display: flex;
      justify-content: space-between;
      padding: 6px 0;
      border-top: 1px solid var(--hair);
    }
    .tempo {
      color: var(--text-subtle);
      font-variant-numeric: tabular-nums;
    }
    .atencao {
      color: var(--warning);
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
      margin-top: var(--space-6);
    }
  `,
})
export class AudioRetentionDialog {
  readonly projectId = input.required<string>();
  readonly retention = input.required<AudioRetention>();
  /** O prazo mudou ou um áudio foi apagado. */
  readonly changed = output<AudioRetention>();
  readonly closed = output();

  private readonly api = inject(LINTEL_API);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly clock = clock;
  /** Um prazo escrito à mão no `projeto.yaml` aparece junto com os prontos. */
  protected readonly options = computed(() => {
    const { days } = this.retention();
    return days && !OPTIONS.includes(days) ? [...OPTIONS, days].sort((a, b) => a - b) : OPTIONS;
  });

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (!dialog.open) dialog.showModal();
    });
  }

  protected name(id: string): string {
    const name = meetingName(id);
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  protected close(): void {
    if (!this.busy()) this.closed.emit();
  }

  protected setDays(value: string): Promise<void> {
    return this.run(async () => {
      await this.api.projects.setAudioRetention(this.projectId(), value ? Number(value) : null);
      return this.api.meetings.expiredAudio(this.projectId());
    });
  }

  protected deleteExpired(): Promise<void> {
    const ids = this.retention().expired.map((m) => m.id);
    return this.run(() => this.api.meetings.deleteExpiredAudio(this.projectId(), ids));
  }

  private async run(action: () => Promise<AudioRetention>): Promise<void> {
    this.error.set(null);
    this.busy.set(true);
    try {
      this.changed.emit(await action());
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
