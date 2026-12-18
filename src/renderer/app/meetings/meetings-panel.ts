import { Component, computed, DestroyRef, effect, ElementRef, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import {
  meetingAudioUrl,
  type MeetingMode,
  type MeetingSummary,
  type TranscriptLine,
  type TranscriptSpeaker,
  type TranscriptState,
} from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage, formatDate } from '../core/format';
import { icons } from '../core/icons';
import { clock, meter, Recorder } from './recorder';

const MODES: { id: MeetingMode; label: string }[] = [
  { id: 'online', label: 'Online' },
  { id: 'presencial', label: 'Presencial' },
  { id: 'hibrida', label: 'Híbrida' },
];

/** Enquanto alguma transcrição anda, a lista é relida para mostrar o progresso. */
const BUSY: (TranscriptState | undefined)[] = ['na-fila', 'baixando', 'removendo-eco', 'medindo', 'transcrevendo'];
const POLL_MS = 2_000;

const SPEAKER_LABEL: Record<TranscriptSpeaker, string> = { voce: 'Você', sala: 'Sala', outros: 'Outros' };

/** Etapa Reuniões, no painel do artefato: preparar e gravar uma reunião, anotar durante e listar as gravadas. */
@Component({
  selector: 'app-meetings-panel',
  template: `
    <section class="painel">
      @if (state() === 'fechado') {
        <div class="topo">
          <p class="label">Reuniões · {{ meetings().length }}</p>
          <button class="btn" data-testid="new-recording" (click)="prepare()">
            <svg class="rec" viewBox="0 0 24 24"><path [attr.d]="icons.mic" /></svg>
            Nova gravação
          </button>
        </div>
      }

      @if (state() === 'preparando' || state() === 'pronto') {
        <div class="cartao" data-testid="rec-setup">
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
            <button class="btn" data-testid="rec-start" [disabled]="state() !== 'pronto'" (click)="start()">
              <span class="ponto-rec"></span>
              Gravar
            </button>
          </div>
        </div>
      }

      @if ((state() === 'gravando' || state() === 'parando') && rec.projectId() !== projectId()) {
        <p class="caption">Há uma gravação em curso em outro projeto. Pare aquela antes de gravar aqui.</p>
      } @else if (state() === 'gravando' || state() === 'parando') {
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
          @if (rec.leak()) {
            <p class="caption vazamento" data-testid="rec-leak">
              O microfone está captando o som da chamada, mesmo de fone. O eco sai na transcrição.
            </p>
          }
          @for (note of rec.notes(); track $index) {
            <p class="nota"><span class="mono tempo">{{ clock(note.at) }}</span> {{ note.text }}</p>
          }
          @if (draft().length) {
            <div class="rascunho" data-testid="rec-draft">
              <span class="caption">Rascunho ao vivo · a transcrição final sai ao parar</span>
              @for (line of draft(); track line.at + (line.track ?? '')) {
                <p class="fala">
                  <span class="mono tempo">{{ clock(line.at) }}</span>
                  @if (line.track) {
                    <span class="falante">{{ line.track === 'mic' ? 'Você' : 'Outros' }}</span>
                  }
                  {{ line.text }}
                </p>
              }
            </div>
          }
        </div>
      }

      @if (rec.error() ?? error(); as message) {
        <p class="erro" data-testid="rec-error">{{ message }}</p>
      }

      @for (m of meetings(); track m.id) {
        <div class="item" data-testid="meeting-item">
          <div class="linha">
            <span class="mono">{{ m.id }}</span>
            @if (m.interrupted) {
              <span class="selo aviso" data-testid="meeting-interrupted">interrompida</span>
            }
            @if (!m.audio.length) {
              <span class="selo">áudio apagado</span>
            }
            <span class="espaco"></span>
            @if (m.transcript?.state === 'pronta') {
              <button class="btn btn-ghost" data-testid="open-transcript" [attr.aria-expanded]="opened()?.id === m.id" (click)="toggleTranscript(m)">
                {{ opened()?.id === m.id ? 'Fechar transcrição' : 'Ver transcrição' }}
              </button>
            }
            @if (m.audio.length && (!m.transcript || m.transcript.state === 'falhou')) {
              <button class="btn btn-ghost" data-testid="transcribe" (click)="transcribe(m)">
                {{ m.transcript ? 'Tentar de novo' : 'Transcrever' }}
              </button>
            }
            @if (m.audio.length) {
              <button class="btn btn-ghost" data-testid="delete-audio" title="Apagar áudio" aria-label="Apagar áudio" (click)="deleteAudio(m)">
                <svg viewBox="0 0 24 24"><path [attr.d]="icons.trash" /></svg>
              </button>
            }
          </div>
          <span class="caption">
            {{ formatDate(m.startedAt) }} · <span class="mono tempo">{{ clock(m.durationSec) }}</span> · {{ modeLabel(m.mode) }}
            @if (m.transcript; as t) {
              ·
              <span
                class="transcricao"
                [class.aviso]="t.state === 'falhou'"
                [attr.title]="t.error"
                [attr.data-state]="t.state"
                data-testid="meeting-transcript"
                >{{ transcriptLabel(t.state, t.progress) }}</span
              >
            }
          </span>
          @if (opened(); as o) {
            @if (o.id === m.id) {
              <div class="transcricao-aberta" data-testid="transcript">
                @if (m.audio.length) {
                  <audio
                    #player
                    controls
                    preload="metadata"
                    data-testid="transcript-audio"
                    [src]="audioUrl(m)"
                    (timeupdate)="playhead.set(player.currentTime)"
                  ></audio>
                } @else {
                  <p class="caption">O áudio foi apagado: a transcrição fica só para ler.</p>
                }
                @for (line of o.lines; track $index) {
                  <button
                    class="fala clicavel"
                    data-testid="transcript-line"
                    [class.atual]="playhead() >= line.start && playhead() < line.end"
                    [disabled]="!m.audio.length"
                    (click)="play(line)"
                  >
                    <span class="mono tempo">{{ clock(line.start) }}</span>
                    <span class="falante">{{ speakerLabel[line.speaker] }}</span>
                    {{ line.text }}
                  </button>
                } @empty {
                  <p class="caption">Nenhuma fala detectada.</p>
                }
              </div>
            }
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
      grid-template-columns: 72px 1fr;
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
      flex: none;
      border-radius: 50%;
      background: var(--danger);
    }
    .btn .rec {
      color: var(--danger);
    }
    .timer {
      color: var(--danger);
      font-variant-numeric: tabular-nums;
    }
    .nota {
      margin: 0;
      font: var(--font-body);
    }
    .vazamento {
      margin: 0;
      color: var(--warning);
    }
    .rascunho {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }
    .fala {
      margin: 0;
      font: var(--font-body);
      color: var(--text-muted);
    }
    .falante {
      font-weight: 600;
    }
    .transcricao-aberta {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding-top: var(--space-2);
    }
    .transcricao-aberta audio {
      width: 100%;
      height: 32px;
      margin-bottom: var(--space-1);
    }
    .clicavel {
      padding: var(--space-1) var(--space-2);
      border: 0;
      border-radius: var(--radius-sm);
      background: transparent;
      text-align: left;
      cursor: pointer;
    }
    .clicavel:hover:not(:disabled),
    .clicavel.atual {
      background: var(--hover);
      color: var(--text);
    }
    .clicavel:disabled {
      cursor: default;
    }
    .clicavel .tempo,
    .clicavel .falante {
      margin-right: var(--space-2);
    }
    .tempo {
      color: var(--text-subtle);
      font-variant-numeric: tabular-nums;
    }
    .item {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: var(--space-2) 0;
      border-top: 1px solid var(--hair);
    }
    .linha {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 28px;
    }
    .linha .mono {
      white-space: nowrap;
    }
    .espaco {
      flex: 1;
    }
    .transcricao {
      font-variant-numeric: tabular-nums;
    }
    .transcricao.aviso {
      color: var(--warning);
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
  protected readonly speakerLabel = SPEAKER_LABEL;

  readonly projectId = input.required<string>();
  /** Uma gravação ou uma transcrição terminou: a pasta da etapa ganhou arquivos. */
  readonly stopped = output();

  protected readonly meetings = signal<MeetingSummary[]>([]);
  protected readonly mics = signal<MediaDeviceInfo[]>([]);
  protected readonly mode = signal<MeetingMode>('online');
  protected readonly micId = signal<string | null>(null);
  protected readonly headphones = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly state = this.rec.state;
  protected readonly micLevel = computed(() => meter(this.rec.levels().mic));
  /** As últimas falas do rascunho: o cartão não cresce sem fim numa reunião longa. */
  protected readonly draft = computed(() => this.rec.draft().slice(-8));
  protected readonly sysLevel = computed(() => meter(this.rec.levels().sistema));
  /** A transcrição aberta na lista, uma de cada vez. */
  protected readonly opened = signal<{ id: string; lines: TranscriptLine[] } | null>(null);
  /** Onde o player está, em segundos, para destacar a fala que toca. */
  protected readonly playhead = signal(0);
  private readonly player = viewChild<ElementRef<HTMLAudioElement>>('player');

  private poll: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      untracked(() => void this.load(projectId));
    });
    effect(() => {
      const busy = this.meetings().some((m) => BUSY.includes(m.transcript?.state));
      clearTimeout(this.poll);
      if (busy) this.poll = setTimeout(() => void this.load(untracked(this.projectId)), POLL_MS);
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.poll));
  }

  protected transcriptLabel(state: TranscriptState, progress: number): string {
    const percent = `${Math.round(progress * 100)}%`;
    switch (state) {
      case 'na-fila':
        return 'transcrição na fila';
      case 'baixando':
        return `baixando modelo ${percent}`;
      case 'removendo-eco':
        return `removendo o eco ${percent}`;
      case 'medindo':
        return 'medindo o computador';
      case 'transcrevendo':
        return `transcrevendo ${percent}`;
      case 'pronta':
        return 'transcrita';
      case 'falhou':
        return 'transcrição falhou';
    }
  }

  protected modeLabel(mode: MeetingMode): string {
    return MODES.find((m) => m.id === mode)?.label ?? mode;
  }

  private async load(projectId: string): Promise<void> {
    try {
      const before = this.meetings();
      const meetings = await this.api.meetings.list(projectId);
      this.meetings.set(meetings);
      // Uma transcrição que acabou de ficar pronta pôs arquivos na pasta da etapa.
      const finished = meetings.some(
        (m) => m.transcript?.state === 'pronta' && BUSY.includes(before.find((b) => b.id === m.id)?.transcript?.state),
      );
      if (finished) this.stopped.emit();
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
    await this.api.meetings.prefs({ mode, micId: this.micId(), headphones: this.headphones() });
    await this.rec.start(this.projectId(), mode, headphones, micLabel);
  }

  protected addNote(field: HTMLInputElement): void {
    this.rec.addNote(field.value);
    field.value = '';
  }

  protected async stop(): Promise<void> {
    await this.rec.stop();
    await this.load(this.projectId());
    this.stopped.emit();
  }

  protected async transcribe(meeting: MeetingSummary): Promise<void> {
    this.error.set(null);
    try {
      this.meetings.set(await this.api.meetings.transcribe(this.projectId(), meeting.id));
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }

  protected audioUrl(meeting: MeetingSummary): string {
    return meetingAudioUrl(this.projectId(), meeting.id);
  }

  protected async toggleTranscript(meeting: MeetingSummary): Promise<void> {
    this.playhead.set(0);
    if (this.opened()?.id === meeting.id) {
      this.opened.set(null);
      return;
    }
    try {
      this.opened.set({ id: meeting.id, lines: await this.api.meetings.transcript(this.projectId(), meeting.id) });
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }

  /** Clicar numa fala toca o áudio daquele ponto. */
  protected play(line: TranscriptLine): void {
    const audio = this.player()?.nativeElement;
    if (!audio) return;
    audio.currentTime = line.start;
    void audio.play().catch((error: unknown) => this.error.set(errorMessage(error)));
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
