import { inject, Injectable, signal } from '@angular/core';
import { SAMPLE_RATE, type DraftLine, type MeetingMode, type MeetingNote, type MeetingSummary } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage } from '../core/format';

/** Ganho fixo do microfone. Sem o AGC do Chromium o nível vem baixo; o limitador segura os picos. */
const MIC_GAIN = 2;
/** Um pedaço por segundo: uma queda perde no máximo isso, mais o que estava em trânsito. */
const CHUNK_SAMPLES = SAMPLE_RATE;
/** -120 dBFS: ninguém ouve, e fica abaixo do menor passo dos WAVs de 16 bits. */
const KEEP_ALIVE_LEVEL = 1e-6;

/** Barras da forma de onda na barra de título. */
const WAVE_BARS = 5;
/** Barras da onda sobre o composer: 6,4 s de história, a 10 níveis por segundo. */
const TRACE_BARS = 64;

/** `mm:ss`, ou `h:mm:ss` passada uma hora. */
export function clock(seconds: number): string {
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Pico linear em porcentagem do medidor, em dB de -60 a 0. */
export function meter(peak: number): number {
  if (peak <= 0) return 0;
  return Math.max(0, Math.min(1, (20 * Math.log10(peak) + 60) / 60)) * 100;
}

export interface Levels {
  mic: number;
  sistema: number;
}

export type RecorderState = 'fechado' | 'preparando' | 'pronto' | 'gravando' | 'parando';

interface WorkletMessage {
  type: 'nivel' | 'pedaco' | 'parou';
  mic?: number | ArrayBuffer;
  sys?: number | ArrayBuffer;
  samples?: number;
  sampleIndex?: number;
}

/**
 * Captura das duas trilhas no renderer (ADR-0019): microfone por `getUserMedia`, sem os
 * tratamentos do Chromium, e áudio do sistema por `getDisplayMedia` (loopback do Windows, o main
 * responde pelo `setDisplayMediaRequestHandler`). As duas entram no mesmo AudioContext de 16 kHz
 * e no mesmo AudioWorklet; os pedaços vão para o main, que grava os WAVs.
 */
@Injectable({ providedIn: 'root' })
export class Recorder {
  private readonly api = inject(LINTEL_API);

  readonly state = signal<RecorderState>('fechado');
  readonly levels = signal<Levels>({ mic: 0, sistema: 0 });
  /** Segundos gravados, contados pelas amostras (o mesmo relógio das trilhas). */
  readonly elapsed = signal(0);
  readonly error = signal<string | null>(null);
  /** O último `open` falhou: `error` diz por quê, e a pessoa pode trocar a fonte e tentar de novo. */
  readonly openFailed = signal(false);
  /** De fone, o microfone está captando o som da chamada: o main achou vazamento (ADR-0019). */
  readonly leak = signal(false);
  /** O rascunho ao vivo da gravação em curso, quando o benchmark liberou (ADR-0009). Some ao parar. */
  readonly draft = signal<DraftLine[]>([]);
  readonly meeting = signal<MeetingSummary | null>(null);
  /** Projeto da gravação em curso: a barra de título volta para ele. */
  readonly projectId = signal<string | null>(null);
  /** Notas da gravação em curso. Ficam aqui para sobreviver à troca de etapa ou de projeto. */
  readonly notes = signal<MeetingNote[]>([]);
  /** Últimos níveis do microfone e do sistema somados, em % do medidor, para a forma de onda. */
  readonly wave = signal<number[]>(Array(WAVE_BARS).fill(0));
  /** A mesma medida, com mais história: a onda que corre em cima do composer. */
  readonly trace = signal<number[]>(Array(TRACE_BARS).fill(0));

  private context: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private streams: MediaStream[] = [];
  private opening = 0;
  /** O main está criando a gravação: o áudio aberto já é dela. */
  readonly starting = signal(false);
  /** Pediram para fechar enquanto o main respondia: se ele recusar, o áudio não fica aberto. */
  private closeIfRefused = false;
  private hasSystem = false;
  /** Envios ao main em ordem; parar espera o último. */
  private sending: Promise<void> = Promise.resolve();
  private stopped: ((samples: number) => void) | null = null;
  // Chamadas diretas em vez de `effect`: com a janela minimizada o Angular pode atrasar a tela.
  private readonly changeListeners = new Set<() => void>();
  private readonly stopListeners = new Set<(projectId: string) => void>();

  /** Tempo, nível, nota ou estado da gravação mudou. */
  onChange(listener: () => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  /** Uma gravação terminou, mandada parar de qualquer lugar. */
  onStopped(listener: (projectId: string) => void): () => void {
    this.stopListeners.add(listener);
    return () => this.stopListeners.delete(listener);
  }

  private changed(): void {
    for (const listener of this.changeListeners) listener();
  }

  /** Microfones disponíveis. Os nomes só aparecem depois da primeira permissão. */
  async microphones(): Promise<MediaDeviceInfo[]> {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'audioinput');
  }

  /**
   * Abre as fontes e liga os medidores, sem gravar ainda. Chamar de um clique: o `getDisplayMedia`
   * exige gesto do usuário, por isso ele vem antes de qualquer outra espera.
   */
  async open(micId: string | null, mode: MeetingMode): Promise<void> {
    if (this.starting()) return;
    const opening = ++this.opening;
    await this.release();
    if (opening !== this.opening) return;
    this.state.set('preparando');
    this.error.set(null);
    this.openFailed.set(false);
    try {
      const system = mode === 'presencial' ? null : await this.systemStream();
      if (system && !this.keepStream(system, opening)) return;
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(micId ? { deviceId: { exact: micId } } : {}),
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
      });
      if (!this.keepStream(mic, opening)) return;
      this.hasSystem = !!system;

      const context = new AudioContext({ sampleRate: SAMPLE_RATE });
      this.context = context;
      await context.audioWorklet.addModule('/capture-worklet.js');
      if (opening !== this.opening) return;
      const node = new AudioWorkletNode(context, 'lintel-captura', {
        numberOfInputs: 2,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        processorOptions: { chunkSamples: CHUNK_SAMPLES, micGain: MIC_GAIN },
      });
      this.node = node;
      context.createMediaStreamSource(mic).connect(node, 0, 0);
      if (system) context.createMediaStreamSource(system).connect(node, 0, 1);
      // Sem ligação ao destino o Chromium pode parar de chamar o processor. O worklet não escreve na saída.
      node.connect(context.destination);
      // Uma saída em silêncio total faz a captura perder áudio depois de 30 s com a janela fora da vista.
      const keepAlive = new ConstantSourceNode(context, { offset: KEEP_ALIVE_LEVEL });
      keepAlive.connect(context.destination);
      keepAlive.start();
      node.port.onmessage = ({ data }: MessageEvent<WorkletMessage>) => this.onWorklet(data);
      this.state.set('pronto');
    } catch (error) {
      if (opening !== this.opening) return;
      await this.release();
      if (opening !== this.opening) return;
      this.state.set('fechado');
      this.error.set(captureError(error));
      this.openFailed.set(true);
    }
  }

  async start(projectId: string, mode: MeetingMode, headphones: boolean, micLabel: string): Promise<void> {
    if (this.state() !== 'pronto' || !this.node) return;
    this.error.set(null);
    // Um segundo clique antes da resposta abriria outra gravação.
    this.state.set('preparando');
    this.starting.set(true);
    this.closeIfRefused = false;
    try {
      this.meeting.set(await this.api.meetings.start({ projectId, mode, headphones, micLabel }));
    } catch (error) {
      this.error.set(errorMessage(error));
      this.state.set('pronto');
      this.starting.set(false);
      if (this.closeIfRefused) await this.close();
      return;
    }
    this.starting.set(false);
    this.elapsed.set(0);
    this.leak.set(false);
    this.draft.set([]);
    this.notes.set([]);
    this.projectId.set(projectId);
    this.state.set('gravando');
    this.node.port.postMessage({ type: 'gravar' });
    this.changed();
  }

  /** Marca a nota no tempo atual da gravação. */
  addNote(text: string): void {
    if (this.state() !== 'gravando' || !text.trim()) return;
    this.notes.update((notes) => [...notes, { at: Math.floor(this.elapsed()), text: text.trim() }]);
    this.changed();
  }

  async stop(): Promise<MeetingSummary | null> {
    const notes = this.notes();
    const meeting = this.meeting();
    if (this.state() !== 'gravando' || !this.node || !meeting) return null;
    this.state.set('parando');
    this.changed();
    const projectId = this.projectId();
    await new Promise<number>((resolve) => {
      this.stopped = resolve;
      this.node?.port.postMessage({ type: 'parar' });
    });
    await this.sending;
    await this.release();
    try {
      return await this.api.meetings.stop({ meetingId: meeting.id, notes });
    } catch (error) {
      this.error.set(errorMessage(error));
      this.changed();
      return null;
    } finally {
      this.meeting.set(null);
      this.projectId.set(null);
      this.notes.set([]);
      this.state.set('fechado');
      this.changed();
      if (projectId) for (const listener of this.stopListeners) listener(projectId);
    }
  }

  /** Fecha a preparação sem gravar. Com a gravação começando, só fecha se o main a recusar. */
  async close(): Promise<void> {
    if (this.starting()) {
      this.closeIfRefused = true;
      return;
    }
    const closing = ++this.opening;
    await this.release();
    if (closing !== this.opening) return;
    this.state.set('fechado');
    if (this.openFailed()) this.error.set(null);
    this.openFailed.set(false);
  }

  /** A permissão pode chegar depois de fechar a preparação ou trocar de microfone. */
  private keepStream(stream: MediaStream, opening: number): boolean {
    if (opening !== this.opening) {
      for (const track of stream.getTracks()) track.stop();
      return false;
    }
    this.streams.push(stream);
    return true;
  }

  /** Solta microfone, loopback e o AudioContext. */
  private async release(): Promise<void> {
    for (const stream of this.streams) for (const track of stream.getTracks()) track.stop();
    this.streams = [];
    this.node?.port.close();
    this.node = null;
    const context = this.context;
    this.context = null;
    if (context && context.state !== 'closed') await context.close();
    this.levels.set({ mic: 0, sistema: 0 });
    this.wave.set(Array(WAVE_BARS).fill(0));
    this.trace.set(Array(TRACE_BARS).fill(0));
  }

  private async systemStream(): Promise<MediaStream> {
    const stream = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true });
    for (const track of stream.getVideoTracks()) {
      track.stop();
      stream.removeTrack(track);
    }
    if (stream.getAudioTracks().length === 0) throw new Error('sem-audio-do-sistema');
    return stream;
  }

  private onWorklet(message: WorkletMessage): void {
    if (message.type === 'nivel') {
      const levels = { mic: Number(message.mic), sistema: this.hasSystem ? Number(message.sys) : 0 };
      this.levels.set(levels);
      const level = meter(Math.max(levels.mic, levels.sistema));
      this.wave.update((wave) => [...wave.slice(1), level]);
      this.trace.update((trace) => [...trace.slice(1), level]);
      if (this.state() === 'gravando') {
        this.elapsed.set((message.samples ?? 0) / SAMPLE_RATE);
        this.changed();
      }
    } else if (message.type === 'pedaco') {
      const meeting = this.meeting();
      if (!meeting) return;
      const chunk = {
        meetingId: meeting.id,
        sampleIndex: message.sampleIndex ?? 0,
        perfNow: performance.now(),
        mic: message.mic as ArrayBuffer,
        sistema: this.hasSystem ? (message.sys as ArrayBuffer) : null,
      };
      this.sending = this.sending
        .then(() => this.api.meetings.chunk(chunk))
        .then((ack) => {
          if (ack.leak) this.leak.set(true);
          if (ack.draft.length) this.draft.update((lines) => mergeDraft(lines, ack.draft));
        })
        .catch((error: unknown) => {
          this.error.set(`Não deu para gravar no disco: ${errorMessage(error)}`);
          this.changed();
        });
    } else if (message.type === 'parou') {
      this.stopped?.(message.samples ?? 0);
      this.stopped = null;
    }
  }
}

/** A linha que mudou troca a de mesmo `id`, no lugar dela; a que ficou sem texto sai. */
export function mergeDraft(lines: readonly DraftLine[], changed: readonly DraftLine[]): DraftLine[] {
  const byId = new Map(lines.map((line) => [line.id, line]));
  for (const line of changed) byId.set(line.id, line);
  return [...byId.values()].filter((line) => line.text || line.partial);
}

function captureError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  const message = error instanceof Error ? error.message : String(error);
  if (message === 'sem-audio-do-sistema')
    return 'O Windows não entregou o áudio do sistema. Confira se há um dispositivo de saída ligado.';
  if (name === 'NotAllowedError') return 'O acesso ao microfone foi negado. Libere em Configurações do Windows → Privacidade → Microfone.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Microfone não encontrado. Escolha outro na lista.';
  return `Não deu para abrir o áudio: ${message}`;
}
