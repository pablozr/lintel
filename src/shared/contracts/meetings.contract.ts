export const meetingsChannels = {
  list: 'meetings:list',
  start: 'meetings:start',
  chunk: 'meetings:chunk',
  stop: 'meetings:stop',
  deleteAudio: 'meetings:delete-audio',
  prefs: 'meetings:prefs',
  transcribe: 'meetings:transcribe',
  transcript: 'meetings:transcript',
  waveform: 'meetings:waveform',
} as const;

/** O áudio de uma reunião, servido pelo main com as trilhas misturadas, para o `<audio>` tocar e pular. */
export const MEETING_AUDIO_SCHEME = 'lintel-audio';

export function meetingAudioUrl(projectId: string, meetingId: string): string {
  return `${MEETING_AUDIO_SCHEME}://reuniao/${encodeURIComponent(projectId)}/${encodeURIComponent(meetingId)}`;
}

/** Online: você no microfone, a chamada no sistema. Presencial: só o microfone. Híbrida: os dois com gente (ADR-0019). */
export type MeetingMode = 'online' | 'presencial' | 'hibrida';
export type Track = 'mic' | 'sistema';

/** Taxa das trilhas gravadas: a que o Whisper e o sherpa-onnx esperam (guia de diarização). */
export const SAMPLE_RATE = 16_000;

export interface MeetingSummary {
  /** Também o nome da pasta em `reunioes/`, como `2026-12-17-1430`. */
  id: string;
  mode: MeetingMode;
  headphones: boolean;
  startedAt: string;
  endedAt: string | null;
  durationSec: number;
  /** O app fechou no meio: a gravação foi recuperada do que já estava no disco. */
  interrupted: boolean;
  /** Trilhas com o WAV ainda no disco. Vazio depois de "Apagar áudio". */
  audio: Track[];
  /** A passada final do Whisper, ou null se a reunião nunca foi transcrita. */
  transcript: TranscriptStatus | null;
}

/**
 * `baixando`: o modelo do Whisper ainda está vindo. `removendo-eco`: o som da chamada sai do
 * microfone (ADR-0019). `medindo`: o benchmark da primeira transcrição da máquina, que escolhe o modelo.
 */
export type TranscriptState = 'na-fila' | 'baixando' | 'removendo-eco' | 'medindo' | 'transcrevendo' | 'pronta' | 'falhou';

export interface TranscriptStatus {
  state: TranscriptState;
  /** De 0 a 1 dentro do estado: o download em `baixando`, os trechos em `transcrevendo`. */
  progress: number;
  error: string | null;
}

/** O que o benchmark do Whisper mediu nesta máquina (ADR-0009). Fica nas configurações. */
export interface WhisperBenchmark {
  /** O modelo da passada final. */
  model: string;
  /** Se o rascunho ao vivo pode ligar durante a gravação. */
  live: boolean;
  /** Fator de tempo real de cada modelo medido: segundos de processamento por segundo de fala. */
  rtf: Record<string, number>;
  measuredAt: string;
}

export interface StartRecordingInput {
  projectId: string;
  mode: MeetingMode;
  headphones: boolean;
  /** Nome do microfone, só para a ficha da reunião. */
  micLabel: string;
}

/**
 * Um pedaço das duas trilhas, já em PCM 16 bits mono a 16 kHz, saído do mesmo AudioWorklet.
 * `sampleIndex` é o contador comum de amostras (ADR-0019) e `perfNow` o relógio do renderer na hora.
 */
export interface AudioChunk {
  meetingId: string;
  sampleIndex: number;
  perfNow: number;
  mic: ArrayBuffer;
  sistema: ArrayBuffer | null;
}

/** Uma fala do rascunho ao vivo (ADR-0009). `track` null: o microfone pega todo mundo, sem falante. */
export interface DraftLine {
  track: Track | null;
  /** Segundos desde o início da gravação. */
  at: number;
  text: string;
}

/**
 * A resposta a cada pedaço. `leak`: de fone, o microfone está captando a chamada (ADR-0019).
 * `draft`: as falas do rascunho ao vivo que ficaram prontas desde o último pedaço.
 */
export interface AudioChunkAck {
  leak: boolean;
  draft: DraftLine[];
}

/** Nesta fase o falante vem da trilha (ADR-0010): você no microfone da online, a sala na presencial, os outros na chamada. */
export type TranscriptSpeaker = 'voce' | 'sala' | 'outros';

/** Uma fala da transcrição final. Os tempos são segundos desde o início da gravação. */
export interface TranscriptLine {
  speaker: TranscriptSpeaker;
  start: number;
  end: number;
  text: string;
  /** As palavras com os tempos do Whisper, para acender a que está tocando. */
  words: TranscriptWord[];
}

export interface TranscriptWord {
  start: number;
  end: number;
  text: string;
}

/** A transcrição para ler e ouvir: as falas e as notas que o usuário tomou durante a gravação. */
export interface MeetingTranscript {
  lines: TranscriptLine[];
  notes: MeetingNote[];
}

export interface MeetingNote {
  /** Segundos desde o início da gravação. */
  at: number;
  text: string;
}

export interface StopRecordingInput {
  meetingId: string;
  notes: MeetingNote[];
}

/** O último jeito de gravar, para a tela de preparação vir preenchida. */
export interface RecordingPrefs {
  mode: MeetingMode;
  micId: string | null;
  headphones: boolean;
}

export interface MeetingsApi {
  list(projectId: string): Promise<MeetingSummary[]>;
  start(input: StartRecordingInput): Promise<MeetingSummary>;
  chunk(chunk: AudioChunk): Promise<AudioChunkAck>;
  stop(input: StopRecordingInput): Promise<MeetingSummary>;
  deleteAudio(projectId: string, meetingId: string): Promise<MeetingSummary[]>;
  prefs(next?: RecordingPrefs): Promise<RecordingPrefs>;
  /** Põe a passada final na fila: numa reunião sem transcrição ou depois de uma falha. Devolve a lista atualizada. */
  transcribe(projectId: string, meetingId: string): Promise<MeetingSummary[]>;
  /** As falas da transcrição final (vazio se a reunião ainda não tem) e as notas da gravação. */
  transcript(projectId: string, meetingId: string): Promise<MeetingTranscript>;
  /** A onda do áudio misturado, para a faixa de reprodução: a altura de cada barra, de 0 a 1. */
  waveform(projectId: string, meetingId: string): Promise<number[]>;
}
