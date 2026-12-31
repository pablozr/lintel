export const meetingsChannels = {
  list: 'meetings:list',
  summary: 'meetings:summary',
  start: 'meetings:start',
  chunk: 'meetings:chunk',
  stop: 'meetings:stop',
  deleteAudio: 'meetings:delete-audio',
  expiredAudio: 'meetings:expired-audio',
  deleteExpiredAudio: 'meetings:delete-expired-audio',
  prefs: 'meetings:prefs',
  transcribe: 'meetings:transcribe',
  transcript: 'meetings:transcript',
  waveform: 'meetings:waveform',
  nameSpeakers: 'meetings:name-speakers',
  correctLine: 'meetings:correct-line',
  correctEverywhere: 'meetings:correct-everywhere',
  voices: 'meetings:voices',
  deleteVoice: 'meetings:delete-voice',
  backUpVoices: 'meetings:back-up-voices',
  restoreVoices: 'meetings:restore-voices',
  models: 'meetings:models',
  downloadModels: 'meetings:download-models',
  addExample: 'meetings:add-example',
  chooseTranscript: 'meetings:choose-transcript',
  importTranscript: 'meetings:import-transcript',
  chooseRecording: 'meetings:choose-recording',
  importRecording: 'meetings:import-recording',
  cancelImport: 'meetings:cancel-import',
  importProgress: 'meetings:import-progress',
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
  /** A passada final, ou null se a reunião nunca foi transcrita. */
  transcript: TranscriptStatus | null;
  /** A reunião fictícia que vem com o app: nunca teve áudio. */
  example?: boolean;
  /** De onde veio, se não foi gravada no app: de uma transcrição pronta (nunca teve áudio) ou de um arquivo de áudio ou vídeo. */
  importedFrom?: 'vtt' | 'audio';
}

/** O projeto que recebe a reunião de exemplo, na pasta padrão. */
export const EXAMPLE_PROJECT = 'Exemplo: Padaria Trigo Bom';

/** Os modelos de voz nesta máquina: a transcrição e a separação de falantes não rodam sem eles. */
export interface VoiceModels {
  state: 'faltam' | 'baixando' | 'prontos' | 'falhou';
  missingBytes: number;
  /** De 0 a 1, sobre o que faltava quando o download começou. */
  progress: number;
  error: string | null;
}

/** O prazo do áudio no projeto (null: nunca apagar) e as reuniões já transcritas que passaram dele (ADR-0032). */
export interface AudioRetention {
  days: number | null;
  expired: MeetingSummary[];
}

/**
 * `baixando`: o modelo de transcrição ainda está vindo. `removendo-eco`: o som da chamada sai do
 * microfone (ADR-0019). `medindo`: o benchmark da primeira transcrição da máquina, que decide o ao vivo.
 * `separando-falantes`: a diarização, que diz quem falou cada palavra (fase 3b).
 */
export type TranscriptState =
  | 'na-fila'
  | 'baixando'
  | 'removendo-eco'
  | 'medindo'
  | 'transcrevendo'
  | 'separando-falantes'
  | 'pronta'
  | 'falhou';

export interface TranscriptStatus {
  state: TranscriptState;
  /** De 0 a 1 dentro do estado: o download em `baixando`, os trechos em `transcrevendo`. */
  progress: number;
  error: string | null;
}

/** O que o benchmark do Whisper mediu nesta máquina (ADR-0009). Fica nas configurações. */
export interface WhisperBenchmark {
  /** O modelo da passada final: `parakeet` desde a ADR-0026. Os benchmarks de antes guardam o do Whisper, que não vale mais. */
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

/**
 * Uma fala do rascunho ao vivo (ADR-0009, ADR-0050). `track` null: o microfone pega todo mundo, sem falante.
 * A mesma linha volta enquanto a pessoa fala: a tela troca pelo `id`, e tira a que veio sem texto nenhum.
 */
export interface DraftLine {
  /** Único na gravação. */
  id: string;
  track: Track | null;
  /** Segundos desde o início da gravação. */
  at: number;
  /** O que não muda mais. */
  text: string;
  /** O palpite do momento, que ainda pode mudar. Vazio quando não há. */
  partial: string;
}

/**
 * A resposta a cada pedaço. `leak`: de fone, o microfone está captando a chamada (ADR-0019).
 * `draft`: as falas do rascunho ao vivo novas ou alteradas desde o último pedaço.
 */
export interface AudioChunkAck {
  leak: boolean;
  draft: DraftLine[];
}

/**
 * Quem fala. Da trilha (ADR-0010): `voce` no microfone da online, `sala` no da presencial,
 * `outros` na chamada. Da diarização (fase 3b), um id por trilha: `mic:0`, `sistema:1`.
 */
export type TranscriptSpeaker = string;

/** Uma fala da transcrição final. Os tempos são segundos desde o início da gravação. */
export interface TranscriptLine {
  speaker: TranscriptSpeaker;
  /** Outra pessoa falava ao mesmo tempo: o texto pode ter pedaços das duas. */
  overlap?: boolean;
  start: number;
  end: number;
  text: string;
  /** As palavras com os tempos do Whisper, para acender a que está tocando. */
  words: TranscriptWord[];
  /** Só na fala corrigida pela pessoa: o que o modelo tinha escrito (ADR-0034). */
  original?: { text: string; speaker: TranscriptSpeaker };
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
  /** Os falantes que aparecem nas falas, na ordem em que falaram pela primeira vez. */
  speakers: TranscriptSpeakerInfo[];
}

/** A impressão de voz vem por canal: a mesma voz pela chamada e pelo microfone de mesa soa diferente (ADR-0019). */
export type VoiceChannel = 'sistema' | 'microfone';

export interface TranscriptSpeakerInfo {
  id: TranscriptSpeaker;
  track: Track;
  /** O que a tela mostra: o nome dado, ou "Você", "Falante 2", "Na sala 1". */
  label: string;
  /** O nome confirmado pelo usuário, ou null. Só os falantes da diarização recebem nome. */
  name: string | null;
  /** Só os falantes da diarização recebem nome; `voce`, `sala` e `outros` vêm da trilha. */
  nameable: boolean;
  /** O nome que o app acha que é, para um falante ainda sem nome. */
  suggestion: SpeakerSuggestion | null;
}

/**
 * `voz`: parecida com uma voz salva de outra reunião (ADR-0015); `sure` diz se passou do limiar
 * alto, e então o nome vem preenchido, ou se está na faixa de dúvida, e a tela pergunta.
 * `apresentacao`: o falante disse o nome nos primeiros minutos ("eu sou a Ana").
 */
export interface SpeakerSuggestion {
  name: string;
  source: 'voz' | 'apresentacao';
  sure: boolean;
}

/** O nome de cada falante da diarização; null tira o nome. */
export interface NameSpeakersInput {
  projectId: string;
  meetingId: string;
  names: Record<TranscriptSpeaker, string | null>;
}

/** O texto e o falante certos de uma fala. Iguais aos do original, a correção é desfeita. */
export interface CorrectLineInput {
  projectId: string;
  meetingId: string;
  /** A posição da fala em `MeetingTranscript.lines`. */
  line: number;
  /** O texto que a tela mostra, para não corrigir outra fala se a transcrição mudou por baixo. */
  current: string;
  text: string;
  speaker: TranscriptSpeaker;
}

/** A troca de uma palavra ou expressão em várias falas, como a pessoa confirmou na prévia. */
export interface CorrectEverywhereInput {
  projectId: string;
  meetingId: string;
  /** Texto a procurar, como palavra inteira. */
  term: string;
  replacement: string;
  caseSensitive: boolean;
  /** As falas marcadas: a posição em `MeetingTranscript.lines` e o texto que a tela mostrava. */
  lines: { line: number; current: string }[];
}

/** O que voltou de uma cópia das vozes. `kept`: já havia aqui uma voz igual ou mais nova da pessoa. */
export interface RestoredVoices {
  restored: number;
  kept: number;
  voices: SavedVoiceInfo[];
}

/** Uma impressão de voz salva em `%APPDATA%/Lintel/vozes.sqlite`. O vetor não sai do main. */
export interface SavedVoiceInfo {
  id: string;
  name: string;
  channel: VoiceChannel;
  /** Em quantas reuniões a voz foi confirmada acima do limiar alto. */
  meetings: number;
  updatedAt: string;
  /** Salva com um modelo de voz antigo: não é sugerida até a pessoa ganhar nome de novo numa reunião (ADR-0028). */
  outdated: boolean;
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

export interface ImportedTranscript {
  /** Vazia quando a reunião entrou e a lista não pôde ser lida. */
  meetings: MeetingSummary[];
  /** A reunião entrou, mas algo depois dela falhou, como o commit. */
  warning: string | null;
}

/** O arquivo escolhido (VTT ou gravação), esperando a data e a hora da reunião. */
export interface ChosenTranscript {
  fileName: string;
  /** A data de modificação do arquivo, o valor inicial da data da reunião. */
  modifiedAt: string;
  /** O que há de estranho no arquivo, sem impedir a importação. */
  warning?: string;
}

export interface MeetingsApi {
  list(projectId: string): Promise<MeetingSummary[]>;
  summary(projectId: string, meetingId: string): Promise<MeetingSummary>;
  start(input: StartRecordingInput): Promise<MeetingSummary>;
  chunk(chunk: AudioChunk): Promise<AudioChunkAck>;
  stop(input: StopRecordingInput): Promise<MeetingSummary>;
  deleteAudio(projectId: string, meetingId: string): Promise<MeetingSummary[]>;
  expiredAudio(projectId: string): Promise<AudioRetention>;
  /** Apaga o áudio vencido das reuniões que a pessoa confirmou e devolve o que ainda está vencido. */
  deleteExpiredAudio(projectId: string, meetingIds: string[]): Promise<AudioRetention>;
  prefs(next?: RecordingPrefs): Promise<RecordingPrefs>;
  /** Põe a passada final na fila: numa reunião sem transcrição ou depois de uma falha. Devolve a lista atualizada. */
  transcribe(projectId: string, meetingId: string): Promise<MeetingSummary[]>;
  /** As falas da transcrição final (vazio se a reunião ainda não tem) e as notas da gravação. */
  transcript(projectId: string, meetingId: string): Promise<MeetingTranscript>;
  /** A onda do áudio misturado, para a faixa de reprodução: a altura de cada barra, de 0 a 1. */
  waveform(projectId: string, meetingId: string): Promise<number[]>;
  /** Dá nome aos falantes, guarda a voz de cada um e devolve a transcrição com os nomes. */
  nameSpeakers(input: NameSpeakersInput): Promise<MeetingTranscript>;
  /** Corrige uma fala, guarda o original à parte e devolve a transcrição corrigida. */
  correctLine(input: CorrectLineInput): Promise<MeetingTranscript>;
  /** Troca uma palavra nas falas escolhidas: uma correção por fala e um commit só. */
  correctEverywhere(input: CorrectEverywhereInput): Promise<MeetingTranscript>;
  /** As vozes salvas, para gerenciar nas configurações. */
  voices(): Promise<SavedVoiceInfo[]>;
  deleteVoice(voiceId: string): Promise<SavedVoiceInfo[]>;
  /** Pergunta onde salvar e grava as vozes cifradas com a senha. Devolve o caminho, ou null se a pessoa desistiu. */
  backUpVoices(password: string): Promise<string | null>;
  restoreVoices(password: string): Promise<RestoredVoices | null>;
  models(): Promise<VoiceModels>;
  /** Começa a baixar o que falta e volta na hora: acompanhe pelo `models`. */
  downloadModels(): Promise<VoiceModels>;
  /** Põe a reunião de exemplo no projeto. Se ela já está lá, não muda nada. */
  addExample(projectId: string): Promise<MeetingSummary[]>;
  /** Abre o seletor de arquivo no processo principal. Null se a pessoa cancelar. */
  chooseTranscript(projectId: string): Promise<ChosenTranscript | null>;
  /** Cria a reunião do arquivo escolhido, na data (ISO) confirmada. */
  importTranscript(projectId: string, startedAt: string): Promise<ImportedTranscript>;
  /** Como `chooseTranscript`, para um arquivo de áudio ou vídeo. Recusa o que não dá para importar. */
  chooseRecording(projectId: string): Promise<ChosenTranscript | null>;
  /** Converte o arquivo escolhido numa reunião com áudio, na data (ISO) confirmada. Null se a pessoa cancelar. */
  importRecording(projectId: string, startedAt: string): Promise<ImportedTranscript | null>;
  cancelImport(): Promise<void>;
  /** Quanto da gravação já foi convertido, de 0 a 1. */
  onImportProgress(listener: (fraction: number) => void): () => void;
}
