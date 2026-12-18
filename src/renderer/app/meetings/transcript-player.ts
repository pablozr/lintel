import { Component, computed, DestroyRef, effect, ElementRef, inject, input, output, signal, untracked, viewChild, viewChildren } from '@angular/core';
import { meetingAudioUrl, type TranscriptLine, type TranscriptSpeaker } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Appearance } from '../core/appearance';
import { errorMessage } from '../core/format';
import { icons } from '../core/icons';
import { clock } from './recorder';

const SPEAKER_LABEL: Record<TranscriptSpeaker, string> = { voce: 'Você', sala: 'Sala', outros: 'Outros' };
const RATES = [1, 1.25, 1.5, 2];
const SKIP_SEC = 5;
/** Largura de cada barra da onda com o vão, em px: a onda mostra quantas cabem. */
const BAR_PX = 4;

/**
 * A transcrição aberta com a faixa de reprodução em cima: tocar, a onda da reunião (a parte já
 * tocada escura, com a cabeça de leitura), tempo e velocidade. O `<audio>` fica só na memória.
 * Clicar numa fala toca dali; na fala que toca, as palavras já ditas acendem e a lista acompanha.
 */
@Component({
  selector: 'app-transcript-player',
  host: {
    'data-testid': 'transcript',
    '[attr.data-state]': "playing() ? 'tocando' : 'parado'",
    '[attr.data-time]': 'time().toFixed(2)',
  },
  template: `
    @if (hasAudio()) {
      <div class="faixa">
        <button
          class="tocar"
          data-testid="transcript-play"
          [attr.aria-label]="playing() ? 'Pausar' : 'Tocar'"
          [attr.title]="playing() ? 'Pausar' : 'Tocar'"
          (click)="toggle()"
        >
          <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="playing() ? icons.pause : icons.play" /></svg>
        </button>
        <div
          #onda
          class="onda"
          role="slider"
          tabindex="0"
          data-testid="transcript-wave"
          aria-label="Posição no áudio"
          aria-valuemin="0"
          [attr.aria-valuemax]="duration()"
          [attr.aria-valuenow]="time()"
          [attr.aria-valuetext]="clock(time())"
          (pointerdown)="grab($event)"
          (pointermove)="drag($event)"
          (pointerup)="release($event)"
          (pointercancel)="release($event)"
          (keydown)="key($event)"
        >
          @for (bar of shown(); track $index) {
            <i [style.height.%]="10 + bar * 90" [class.tocada]="$index < playedBars()"></i>
          }
          <span class="cabeca" [style.left.%]="progress() * 100"></span>
        </div>
        <span class="mono tempo">{{ clock(time()) }} / {{ clock(duration()) }}</span>
        <button class="velocidade mono" data-testid="transcript-speed" title="Velocidade" (click)="nextRate()">{{ rateLabel() }}</button>
      </div>
    } @else {
      <p class="caption">O áudio foi apagado: a transcrição fica só para ler.</p>
    }
    <div class="falas">
      @for (line of lines(); track $index; let i = $index) {
        <button #fala class="fala" data-testid="transcript-line" [class.atual]="i === current()" [disabled]="!hasAudio()" (click)="playFrom(line)">
          <span class="mono tempo">{{ clock(line.start) }}</span>
          <span class="falante">{{ speakerLabel[line.speaker] }}</span>
          @if (i === current() && line.words.length) {
            <span class="texto">
              @for (w of line.words; track $index) {
                <span [class.dita]="w.start <= time()">{{ $index ? w.text : w.text.trimStart() }}</span>
              }
            </span>
          } @else {
            <span class="texto">{{ line.text }}</span>
          }
        </button>
      } @empty {
        <p class="caption">Nenhuma fala detectada.</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      padding-top: var(--space-2);
    }
    .faixa {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      height: 40px;
      padding: 0 var(--space-2) 0 var(--space-1);
      border: 1px solid var(--hair);
      border-radius: var(--radius-lg);
      background: var(--surface);
    }
    .tocar {
      flex: none;
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border: 0;
      border-radius: 50%;
      background: var(--accent);
      color: var(--on-accent);
      cursor: pointer;
      transition: background var(--motion-fast) var(--motion-easing);
    }
    .tocar:hover {
      background: var(--accent-hover);
    }
    .tocar .icon {
      width: 14px;
      height: 14px;
      fill: currentColor;
      stroke: none;
    }
    .onda {
      position: relative;
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2px;
      height: 24px;
      border-radius: var(--radius-sm);
      cursor: pointer;
      touch-action: none;
    }
    .onda i {
      flex: 1;
      min-width: 1px;
      max-width: 3px;
      border-radius: 1px;
      background: var(--border-strong);
      opacity: 0.45;
      transition:
        background var(--motion-fast) linear,
        opacity var(--motion-fast) linear;
    }
    .onda i.tocada {
      background: var(--text);
      opacity: 1;
    }
    .cabeca {
      position: absolute;
      top: -3px;
      bottom: -3px;
      width: 2px;
      margin-left: -1px;
      border-radius: 1px;
      background: var(--accent);
      pointer-events: none;
    }
    .tempo {
      flex: none;
      color: var(--text-subtle);
      font: 500 12px/16px var(--font-mono);
      font-variant-numeric: tabular-nums;
    }
    .velocidade {
      flex: none;
      min-width: 44px;
      height: 24px;
      padding: 0 var(--space-2);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-muted);
      font: 500 12px/16px var(--font-mono);
      cursor: pointer;
    }
    .velocidade:hover {
      background: var(--hover);
      color: var(--text);
    }
    .falas {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .fala {
      display: flex;
      align-items: baseline;
      gap: var(--space-2);
      padding: var(--space-1) var(--space-2);
      border: 0;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-body);
      text-align: left;
      cursor: pointer;
      transition: background var(--motion-fast) var(--motion-easing);
    }
    .fala:hover:not(:disabled),
    .fala.atual {
      background: var(--hover);
      color: var(--text);
    }
    .fala:disabled {
      cursor: default;
    }
    .fala .tempo {
      font: 500 12px/21px var(--font-mono);
    }
    .falante {
      flex: none;
      font-weight: 600;
    }
    .fala.atual .texto span {
      color: var(--text-subtle);
      transition: color var(--motion-fast) linear;
    }
    .fala.atual .texto span.dita {
      color: var(--text);
    }
    @media (prefers-reduced-motion: reduce) {
      .onda i,
      .fala,
      .fala.atual .texto span {
        transition: none;
      }
    }
  `,
})
export class TranscriptPlayer {
  private readonly api = inject(LINTEL_API);
  private readonly appearance = inject(Appearance);
  protected readonly icons = icons;
  protected readonly clock = clock;
  protected readonly speakerLabel = SPEAKER_LABEL;

  readonly projectId = input.required<string>();
  readonly meetingId = input.required<string>();
  readonly lines = input.required<TranscriptLine[]>();
  readonly hasAudio = input.required<boolean>();
  /** A duração da ficha, até o áudio dizer a dele. */
  readonly durationSec = input(0);
  /** Erro ao tocar ou ao ler a onda, para o painel mostrar. */
  readonly failed = output<string>();

  protected readonly playing = signal(false);
  protected readonly time = signal(0);
  private readonly audioDuration = signal(0);
  protected readonly duration = computed(() => this.audioDuration() || this.durationSec());
  private readonly rate = signal(1);
  protected readonly rateLabel = computed(() => `${String(this.rate()).replace('.', ',')}×`);
  /** As 120 barras do main; a tela junta grupos vizinhos pelo pico para caber na largura. */
  private readonly bars = signal<number[]>([]);
  private readonly waveWidth = signal(0);
  protected readonly shown = computed(() => fitBars(this.bars(), Math.floor(this.waveWidth() / BAR_PX)));
  protected readonly progress = computed(() => (this.duration() ? Math.min(1, this.time() / this.duration()) : 0));
  protected readonly playedBars = computed(() => Math.round(this.progress() * this.shown().length));
  /** A fala que toca: a última que já começou, enquanto não acabou. */
  protected readonly current = computed(() => {
    const t = this.time();
    return this.lines().findIndex((l) => t >= l.start && t < l.end);
  });

  private readonly falas = viewChildren<ElementRef<HTMLElement>>('fala');
  private readonly wave = viewChild<ElementRef<HTMLElement>>('onda');
  private audio: HTMLAudioElement | null = null;
  private frame = 0;
  private dragging = false;
  private resume = false;

  constructor() {
    effect((onCleanup) => {
      const projectId = this.projectId();
      const meetingId = this.meetingId();
      if (!this.hasAudio()) return;
      const audio = new Audio(meetingAudioUrl(projectId, meetingId));
      audio.preload = 'metadata';
      audio.playbackRate = untracked(this.rate);
      audio.addEventListener('loadedmetadata', () => this.audioDuration.set(Number.isFinite(audio.duration) ? audio.duration : 0));
      audio.addEventListener('play', () => this.startTicking());
      audio.addEventListener('pause', () => this.stopTicking());
      audio.addEventListener('ended', () => this.stopTicking());
      audio.addEventListener('timeupdate', () => this.time.set(audio.currentTime));
      audio.addEventListener('error', () => this.failed.emit('Não deu para tocar o áudio desta reunião.'));
      this.audio = audio;
      let alive = true;
      this.api.meetings
        .waveform(projectId, meetingId)
        .then((bars) => alive && this.bars.set(bars))
        .catch((error: unknown) => this.failed.emit(errorMessage(error)));
      onCleanup(() => {
        alive = false;
        this.stopTicking();
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        this.audio = null;
        this.time.set(0);
      });
    });

    effect((onCleanup) => {
      const wave = this.wave()?.nativeElement;
      if (!wave) return;
      const observer = new ResizeObserver(([entry]) => this.waveWidth.set(entry?.contentRect.width ?? 0));
      observer.observe(wave);
      onCleanup(() => observer.disconnect());
    });

    // A lista acompanha a fala que toca, sem roubar a rolagem de quem está parado lendo.
    effect(() => {
      const index = this.current();
      if (index < 0 || !untracked(this.playing)) return;
      untracked(this.falas)[index]?.nativeElement.scrollIntoView({
        block: 'nearest',
        behavior: untracked(this.appearance.reducedMotion) ? 'auto' : 'smooth',
      });
    });

    inject(DestroyRef).onDestroy(() => this.stopTicking());
  }

  protected toggle(): void {
    const audio = this.audio;
    if (!audio) return;
    if (audio.paused) this.start();
    else audio.pause();
  }

  protected playFrom(line: TranscriptLine): void {
    this.seek(line.start);
    this.start();
  }

  protected nextRate(): void {
    const next = RATES[(RATES.indexOf(this.rate()) + 1) % RATES.length] ?? 1;
    this.rate.set(next);
    if (this.audio) this.audio.playbackRate = next;
  }

  protected grab(event: PointerEvent): void {
    if (event.button !== 0 || !this.audio) return;
    const wave = event.currentTarget as HTMLElement;
    try {
      wave.setPointerCapture(event.pointerId);
    } catch {
      // Um ponteiro sintético não tem captura; o clique ainda pula.
    }
    this.dragging = true;
    this.resume = !this.audio.paused;
    this.audio.pause();
    this.seekTo(event);
  }

  protected drag(event: PointerEvent): void {
    if (this.dragging) this.seekTo(event);
  }

  protected release(event: PointerEvent): void {
    if (!this.dragging) return;
    this.dragging = false;
    if (event.type === 'pointerup') this.seekTo(event);
    if (this.resume) this.start();
  }

  protected key(event: KeyboardEvent): void {
    const audio = this.audio;
    if (!audio) return;
    const moves: Record<string, number> = {
      ArrowLeft: audio.currentTime - SKIP_SEC,
      ArrowRight: audio.currentTime + SKIP_SEC,
      Home: 0,
      End: this.duration(),
    };
    const to = moves[event.key];
    if (to !== undefined) this.seek(to);
    else if (event.key === ' ' || event.key === 'Enter') this.toggle();
    else return;
    event.preventDefault();
  }

  private seekTo(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (!box.width) return;
    this.seek(((event.clientX - box.left) / box.width) * this.duration());
  }

  private seek(seconds: number): void {
    if (!this.audio) return;
    const t = Math.max(0, Math.min(seconds, this.duration() || seconds));
    this.audio.currentTime = t;
    this.time.set(t);
  }

  private start(): void {
    void this.audio?.play().catch((error: unknown) => this.failed.emit(errorMessage(error)));
  }

  /** O `timeupdate` vem a cada ~250 ms; a cada quadro, a cabeça e as palavras andam lisas. */
  private startTicking(): void {
    this.playing.set(true);
    cancelAnimationFrame(this.frame);
    const tick = (): void => {
      if (!this.audio) return;
      this.time.set(this.audio.currentTime);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  private stopTicking(): void {
    this.playing.set(false);
    cancelAnimationFrame(this.frame);
    if (this.audio) this.time.set(this.audio.currentTime);
  }
}

/** Junta as barras em `count` grupos, cada um com o pico do grupo: um estalo curto não some ao encolher. */
function fitBars(bars: readonly number[], count: number): number[] {
  if (count <= 0) return [];
  if (bars.length <= count) return [...bars];
  return Array.from({ length: count }, (_, i) =>
    Math.max(...bars.slice(Math.floor((i * bars.length) / count), Math.floor(((i + 1) * bars.length) / count))),
  );
}
