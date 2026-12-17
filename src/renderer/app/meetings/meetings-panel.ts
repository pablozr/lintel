import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import type { MeetingMode, MeetingNote, MeetingSummary } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage, formatDate } from '../core/format';
import { icons } from '../core/icons';
import { Recorder } from './recorder';

const MODES: { id: MeetingMode; label: string }[] = [
  { id: 'online', label: 'Online' },
  { id: 'presencial', label: 'Presencial' },
  { id: 'hibrida', label: 'Híbrida' },
];

/** `mm:ss`, ou `h:mm:ss` passada uma hora. */
function clock(seconds: number): string {
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Pico linear para a largura do medidor, em dB de -60 a 0. */
function meter(peak: number): number {
  if (peak <= 0) return 0;
  return Math.max(0, Math.min(1, (20 * Math.log10(peak) + 60) / 60)) * 100;
}

/** Etapa Reuniões: preparar e gravar uma reunião, anotar durante e listar as gravadas. */
@Component({
  selector: 'app-meetings-panel',
  template: `
    <section class="painel">
      @if (state() === 'fechado') {
        <div class="topo">
          <p class="label">Reuniões ({{ meetings().length }})</p>
          <button class="btn btn-primary" data-testid="new-recording" (click)="prepare()">
            <svg viewBox="0 0 24 24"><path [attr.d]="icons.mic" /></svg>
            Nova gravação
          </button>
        </div>
      }

      @if (state() === 'preparando' || state() === 'pronto') {
        <div class="cartao" data-testid="rec-setup">
          <p class="label">Nova gravação</p>
          <div class="segmentado" role="radiogroup" aria-label="Modo">
            @for (m of modes; track m.id) {
              <button
                role="radio"
                [attr.aria-checked]="mode() === m.id"
                [class.ativo]="mode() === m.id"
                [attr.data-testid]="'rec-mode-' + m.id"
                (click)="setMode(m.id)"
              >
                {{ m.label }}
              </button>
            }
          </div>

          <label class="campo">
            <span class="caption">Microfone</span>
            <select class="input" data-testid="rec-mic" [value]="micId() ?? ''" (change)="setMic($any($event.target).value)">
              <option value="">Padrão do Windows</option>
              @for (mic of mics(); track mic.deviceId) {
                @if (mic.deviceId !== 'default') {
                  <option [value]="mic.deviceId">{{ mic.label || 'Microfone' }}</option>
                }
              }
            </select>
          </label>

          @if (mode() !== 'presencial') {
            <label class="marcar">
              <input
                type="checkbox"
                data-testid="rec-headphones"
                [checked]="headphones()"
                (change)="headphones.set($any($event.target).checked)"
              />
              Estou de fone
            </label>
          }

          <div class="medidores">
            <div class="medidor">
              <span class="caption">Microfone</span>
              <span class="barra"><span [style.width.%]="micLevel()"></span></span>
            </div>
            @if (mode() !== 'presencial') {
              <div class="medidor">
                <span class="caption">Sistema</span>
                <span class="barra"><span [style.width.%]="sysLevel()"></span></span>
              </div>
            }
          </div>

          <div class="acoes">
            <button class="btn" (click)="cancel()">Cancelar</button>
            <button class="btn btn-primary" data-testid="rec-start" [disabled]="state() !== 'pronto'" (click)="start()">
              Gravar
            </button>
          </div>
        </div>
      }

      @if (state() === 'gravando' || state() === 'parando') {
        <div class="cartao" data-testid="rec-live">
          <div class="topo">
            <span class="ponto-rec"></span>
            <span class="timer mono" data-testid="rec-timer">{{ clock(rec.elapsed()) }}</span>
            <div class="medidores linha">
              <span class="barra"><span [style.width.%]="micLevel()"></span></span>
              @if (mode() !== 'presencial') {
                <span class="barra"><span [style.width.%]="sysLevel()"></span></span>
              }
            </div>
            <button class="btn" data-testid="rec-stop" [disabled]="state() === 'parando'" (click)="stop()">
              <svg viewBox="0 0 24 24"><path [attr.d]="icons.stop" /></svg>
              {{ state() === 'parando' ? 'Parando…' : 'Parar' }}
            </button>
          </div>
          <input
            class="input"
            data-testid="rec-note"
            placeholder="Anotar (Enter marca o tempo)"
            [disabled]="state() === 'parando'"
            (keydown.enter)="addNote($any($event.target))"
          />
          @for (note of notes(); track $index) {
            <p class="nota"><span class="mono tempo">{{ clock(note.at) }}</span> {{ note.text }}</p>
          }
        </div>
      }

      @if (rec.error() ?? error(); as message) {
        <p class="erro" data-testid="rec-error">{{ message }}</p>
      }

      @for (m of meetings(); track m.id) {
        <div class="item" data-testid="meeting-item">
          <span class="mono">{{ m.id }}</span>
          <span class="caption">{{ formatDate(m.startedAt) }}</span>
          <span class="caption mono tempo">{{ clock(m.durationSec) }}</span>
          <span class="caption">{{ modeLabel(m.mode) }}</span>
          @if (m.interrupted) {
            <span class="selo aviso" data-testid="meeting-interrupted">interrompida</span>
          }
          <span class="espaco"></span>
          @if (m.audio.length) {
            <button class="btn btn-ghost" data-testid="delete-audio" (click)="deleteAudio(m)">
              <svg viewBox="0 0 24 24"><path [attr.d]="icons.trash" /></svg>
              Apagar áudio
            </button>
          } @else {
            <span class="selo">áudio apagado</span>
          }
        </div>
      } @empty {
        @if (state() === 'fechado') {
          <p class="caption">Nenhuma reunião gravada ainda.</p>
        }
      }
    </section>
  `,
  styles: `
    .painel {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }
    .topo {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }
    .topo .label {
      flex: 1;
    }
    .cartao {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--surface);
    }
    .segmentado {
      display: inline-flex;
      align-self: flex-start;
      padding: 2px;
      border-radius: var(--radius-md);
      background: var(--hover);
    }
    .segmentado button {
      height: 28px;
      padding: 0 var(--space-3);
      border: 0;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      cursor: pointer;
    }
    .segmentado button.ativo {
      background: var(--surface);
      color: var(--text);
    }
    .campo {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }
    .marcar {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font: var(--font-ui);
    }
    .medidores {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }
    .medidores.linha {
      flex: 1;
    }
    .medidor {
      display: grid;
      grid-template-columns: 80px 1fr;
      align-items: center;
      gap: var(--space-2);
    }
    .barra {
      display: block;
      height: 4px;
      border-radius: var(--radius-sm);
      background: var(--hover);
      overflow: hidden;
    }
    .barra span {
      display: block;
      height: 100%;
      background: var(--accent);
      transition: width var(--motion-fast) linear;
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
    }
    .ponto-rec {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--danger);
    }
    .timer {
      color: var(--danger);
      font-variant-numeric: tabular-nums;
    }
    .nota {
      margin: 0;
      font: var(--font-body);
    }
    .tempo {
      color: var(--text-subtle);
      font-variant-numeric: tabular-nums;
    }
    .item {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-height: 40px;
      border-top: 1px solid var(--border);
    }
    .espaco {
      flex: 1;
    }
    .selo {
      padding: 0 var(--space-2);
      border-radius: var(--radius-sm);
      background: var(--hover);
      font: var(--font-caption);
      color: var(--text-muted);
    }
    .selo.aviso {
      color: var(--warning);
    }
  `,
})
export class MeetingsPanel {
  private readonly api = inject(LINTEL_API);
  protected readonly rec = inject(Recorder);
  protected readonly icons = icons;
  protected readonly modes = MODES;
  protected readonly clock = clock;
  protected readonly formatDate = formatDate;

  readonly projectId = input.required<string>();

  protected readonly meetings = signal<MeetingSummary[]>([]);
  protected readonly mics = signal<MediaDeviceInfo[]>([]);
  protected readonly mode = signal<MeetingMode>('online');
  protected readonly micId = signal<string | null>(null);
  protected readonly headphones = signal(false);
  protected readonly notes = signal<MeetingNote[]>([]);
  protected readonly error = signal<string | null>(null);

  protected readonly state = this.rec.state;
  protected readonly micLevel = computed(() => meter(this.rec.levels().mic));
  protected readonly sysLevel = computed(() => meter(this.rec.levels().sistema));

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      untracked(() => void this.load(projectId));
    });
  }

  protected modeLabel(mode: MeetingMode): string {
    return MODES.find((m) => m.id === mode)?.label ?? mode;
  }

  private async load(projectId: string): Promise<void> {
    try {
      this.meetings.set(await this.api.meetings.list(projectId));
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }

  /** Do clique em "Nova gravação": abre as fontes com as preferências da última vez. */
  protected async prepare(): Promise<void> {
    this.error.set(null);
    const prefs = await this.api.meetings.prefs();
    this.mode.set(prefs.mode);
    this.micId.set(prefs.micId);
    this.headphones.set(prefs.headphones);
    await this.rec.open(prefs.micId, prefs.mode);
    // Os nomes dos microfones só vêm depois da permissão.
    this.mics.set(await this.rec.microphones());
  }

  protected async setMode(mode: MeetingMode): Promise<void> {
    const before = this.mode();
    this.mode.set(mode);
    // O loopback só abre se o modo pede e não estava aberto; o contrário só desliga a trilha.
    if ((before === 'presencial') !== (mode === 'presencial')) await this.rec.open(this.micId(), mode);
  }

  protected async setMic(id: string): Promise<void> {
    this.micId.set(id || null);
    await this.rec.open(this.micId(), this.mode());
  }

  protected async cancel(): Promise<void> {
    await this.rec.close();
  }

  protected async start(): Promise<void> {
    const mode = this.mode();
    const headphones = mode !== 'presencial' && this.headphones();
    const micLabel = this.mics().find((m) => m.deviceId === this.micId())?.label ?? 'Padrão do Windows';
    this.notes.set([]);
    await this.api.meetings.prefs({ mode, micId: this.micId(), headphones: this.headphones() });
    await this.rec.start(this.projectId(), mode, headphones, micLabel);
  }

  protected addNote(field: HTMLInputElement): void {
    const text = field.value.trim();
    if (!text) return;
    this.notes.update((notes) => [...notes, { at: Math.floor(this.rec.elapsed()), text }]);
    field.value = '';
  }

  protected async stop(): Promise<void> {
    await this.rec.stop(this.notes());
    this.notes.set([]);
    await this.load(this.projectId());
  }

  protected async deleteAudio(meeting: MeetingSummary): Promise<void> {
    if (!confirm(`Apagar o áudio de ${meeting.id}? As notas e a transcrição continuam.`)) return;
    try {
      await this.api.meetings.deleteAudio(this.projectId(), meeting.id);
      await this.load(this.projectId());
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }
}
