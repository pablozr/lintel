import type { DraftLine, MeetingSummary, RecordingPrefs, Track, VoiceChannel, WhisperBenchmark } from '../../../../shared/contracts';
import type { LiveEvent, LiveLines } from '../domain/live-lines';
import type { CaptureEntry, MeetingMeta } from '../domain/meeting';
import type { Diarization, SavedVoice } from '../domain/speakers';
import type { ModelDownload } from '../domain/voice-models';
import type { MachineInfo } from '../domain/machine';
import type { Span, TranscribeCheckpoint, Transcript, Word } from '../domain/transcript';
import type { VoiceBackupFile, VoiceVault } from './voice-backup';

export type * from './voice-backup';

/** Uma trilha WAV sendo gravada. O cabeçalho é atualizado a cada pedaço: uma queda perde só o último. */
export interface TrackWriter {
  append(pcm: Uint8Array): Promise<void>;
  /** Bytes de áudio gravados até agora, sem o cabeçalho. */
  readonly dataBytes: number;
  /** Bytes dos pedaços que falharam e ainda não viraram silêncio. */
  readonly missingBytes: number;
  /**
   * Põe todo o silêncio que falta, ou nada, e garante no disco o lugar dos `next` bytes do próximo pedaço.
   * Devolve como desfazer, enquanto nenhum pedaço entrou depois dele.
   */
  fillGap(next: number): Promise<() => Promise<void>>;
  close(): Promise<void>;
}

/** Os arquivos de uma reunião em `reunioes/<id>/`. */
export interface MeetingFiles {
  /** As pastas de reunião que já existem. */
  folders(meetingsDir: string): Promise<string[]>;
  /**
   * Null se a ficha falta, não se lê ou ficou cortada com a cópia completa ao lado. Com `skipFinished`, na
   * recuperação, omite também a já encerrada e a cortada no meio de uma data.
   */
  readMeta(dir: string, options?: { skipFinished: boolean }): Promise<MeetingMeta | null>;
  /**
   * O que dá para saber de uma ficha vazia, cortada ou ausente: a cópia completa que `writeMeta` deixou ao lado ou, sem
   * ela, os campos que sobraram. Null se a ficha se lê. Lança se ela ou a cópia não abre, ou se parece editada à mão.
   */
  lostMeta(dir: string): Promise<Partial<MeetingMeta> | null>;
  /** Troca a ficha de uma vez. Se falhar, a anterior ou uma cópia completa da nova fica no disco (`lostMeta`). */
  writeMeta(dir: string, meta: MeetingMeta): Promise<void>;
  /** Cria a pasta só se ela ainda não existe. False se já existia. */
  createFolder(dir: string): Promise<boolean>;
  /** Cria a pasta e a trilha do zero, só com o cabeçalho. */
  openTrack(path: string): Promise<TrackWriter>;
  /** Acerta o cabeçalho pelo tamanho do arquivo. Devolve os bytes de áudio, ou null se a trilha não existe. */
  repairTrack(path: string): Promise<number | null>;
  /** As trilhas com WAV no disco. */
  audioTracks(dir: string): Promise<Track[]>;
  writeCapture(dir: string, entries: readonly CaptureEntry[]): Promise<void>;
  writeText(path: string, text: string): Promise<void>;
  /** Desfaz uma reunião criada pela metade. */
  removeFolder(dir: string): Promise<void>;
  removeFile(path: string): Promise<void>;
  /** Bytes livres no disco de `dir`, ou null se não der para saber. */
  freeBytes(dir: string): Promise<number | null>;
  /** O texto do arquivo, ou null se ele não existe. */
  readText(path: string): Promise<string | null>;
  exists(path: string): Promise<boolean>;
  /** Apaga os WAVs; ficha, notas e transcrição continuam. */
  deleteAudio(dir: string): Promise<void>;
  /** `samples` amostras de um WAV a partir da amostra `from`, ou menos se ele acabar antes. */
  readSamples(path: string, samples: number, from?: number): Promise<Int16Array>;
  /** Quantas amostras o WAV tem, pelo tamanho do arquivo, ou null se ele não existe. */
  trackSamples(path: string): Promise<number | null>;
}

/** O VTT que a pessoa escolhe no seletor do sistema. O caminho fica no adaptador. */
export interface TranscriptFile {
  /** Null se ela cancelar. `bytes` é null quando o arquivo passa de `maxBytes`. */
  choose(maxBytes: number): Promise<{ name: string; modifiedAt: string; bytes: Uint8Array | null } | null>;
}

/** O áudio ou vídeo que a pessoa escolhe no seletor do sistema. O caminho não sai do processo principal. */
export interface RecordingFile {
  /** Null se ela cancelar. */
  choose(): Promise<{ name: string; modifiedAt: string; path: string; truncated?: boolean } | null>;
}

/** Lê um áudio ou vídeo e o entrega como as trilhas do app: PCM 16 bits mono (ADR-0046). */
export interface AudioDecoding {
  /** Lê só o cabeçalho: recusa o que não dá para importar. `seconds` é null se o arquivo não diz. */
  probe(path: string): Promise<{ seconds: number | null }>;
  /** Entrega os blocos em ordem, um de cada vez: o próximo só sai depois que `onPcm` resolve. */
  decode(path: string, onPcm: (pcm: Uint8Array) => Promise<void>, signal: AbortSignal): Promise<{ seconds: number | null }>;
}

/** Commit da pasta da reunião no git do projeto. O .gitignore já tira o áudio (ADR-0018). */
export interface MeetingCommits {
  /**
   * `paths` relativos à pasta do projeto, como `reunioes/2026-12-17-1430`. No mesmo projeto, um commit
   * por vez, na ordem dos pedidos. Com um merge, rebase, cherry-pick ou revert da pessoa em andamento, recusa. Se falha, o
   * stage dos caminhos volta ao que era. A espera tem limite, contado do pedido: o git que não responde vira erro.
   */
  commit(projectDir: string, paths: readonly string[], message: string): Promise<void>;
  /**
   * Tenta de novo o commit destes caminhos que falhou desde que o app abriu. Devolve false se não há nenhum.
   * Só quando a pessoa pede: sozinho, ele levaria junto o que ela mudou por fora na pasta.
   */
  retry(projectDir: string, paths: readonly string[]): Promise<boolean>;
}

/** Uma gravação em andamento, só na memória do main. */
export interface ActiveRecording {
  projectDir: string;
  dir: string;
  meta: MeetingMeta;
  writers: Partial<Record<Track, TrackWriter>>;
  capture: CaptureEntry[];
  /**
   * A escuta do vazamento (ADR-0019), só de fone: os pedaços desde o primeiro som da chamada,
   * até dar a janela. `found` diz se o microfone capta a chamada.
   */
  leak: { listening: boolean; found: boolean; mic: Int16Array[]; system: Int16Array[]; samples: number };
  /** O texto ao vivo do TinyASR (ADR-0050), ou null sem ele: aí vale o `live`. */
  captions: LiveCaptions | null;
  /** A reserva, o rascunho do Whisper, ou null quando o benchmark não liberou (ADR-0009). */
  live: LiveDraft | null;
  /** A parada em curso: pedaços novos são recusados, e outro pedido de parar espera esta. */
  stopping?: Promise<MeetingSummary>;
}

/** O estado do texto ao vivo de uma gravação. */
export interface LiveCaptions {
  session: LiveSession;
  lines: LiveLines;
  /** Cada trilha tem um falante: só de fone e sem vazamento. Senão, só o microfone é ouvido. */
  separate: boolean;
  /** O motor parou: o próximo pedaço passa para a reserva. */
  failed: boolean;
}

/** O estado do rascunho do Whisper numa gravação. */
export interface LiveDraft {
  /** Onde começa o próximo pedaço, em ms desde o início da gravação. */
  startMs: number;
  /** Os níveis de 10 ms das trilhas somadas, do começo do próximo pedaço até agora. */
  levels: number[];
  /** Um pedaço está no Whisper: o seguinte espera, crescendo até 10 s. */
  busy: boolean;
  /** Falas prontas que ainda não foram para a tela. */
  lines: DraftLine[];
  /** Quantas falas já saíram, para o `id` de cada uma. */
  count: number;
  /** Parar a gravação aborta o pedaço em curso. */
  controller: AbortController;
}

export interface LiveListener {
  heard(track: Track, events: readonly LiveEvent[]): void;
  /** Chamado no máximo uma vez. Depois dele a sessão não ouve mais nada. */
  failed(error: Error): void;
}

export interface LiveSession {
  /** Os pedaços de uma trilha, na ordem, desde o início da gravação. Não espera o motor. */
  push(track: Track, pcm: Int16Array): void;
  /** Quanto áudio já entregue o motor ainda não ouviu. */
  behindMs(): number;
  close(): void;
}

/** O motor do texto ao vivo (ADR-0050): ouve as trilhas sem parar enquanto a reunião grava. */
export interface LiveTranscriber {
  /** Quantos bytes faltam baixar. */
  missing(): Promise<number>;
  /** Baixa o que falta, conferindo o hash. `onProgress` vai de 0 a 1 e só é chamado se houver download. */
  prepare(onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void>;
  /** Volta na hora: a carga do modelo corre por trás, e os pedaços esperam por ela. */
  open(tracks: readonly Track[], listener: LiveListener): LiveSession;
}

export interface TranscriptionSessionOptions {
  model: string;
  threads: number;
  vocabulary: readonly string[];
}

export interface TranscriptionSession {
  transcribe(wavPath: string, window: Span, speech: Span[]): Promise<Word[]>;
  close(): Promise<void>;
}

/**
 * A transcrição local: o Whisper no VAD e na reserva do ao vivo (ADR-0009, ADR-0050), o Parakeet na passada final
 * (ADR-0026). Os tempos são milissegundos desde o início da trilha.
 */
export interface Transcriber {
  /** Mantém o modelo carregado só para as janelas sequenciais desta passada. */
  openSession?(options: TranscriptionSessionOptions, signal: AbortSignal): TranscriptionSession | undefined;
  /** Quantos bytes faltam baixar do modelo e do VAD. */
  missing(model: string): Promise<number>;
  /** Baixa o que falta do modelo e do VAD, conferindo o hash. `onProgress` vai de 0 a 1 e só é chamado se houver download. */
  prepare(model: string, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void>;
  /** Quando disponível, permite planejar as janelas durante o download do reconhecedor. */
  prepareVad?(signal: AbortSignal): Promise<void>;
  /** As falas da trilha pelo Silero VAD: o silêncio não vai para o Whisper (ADR-0015). */
  speech(wavPath: string, signal: AbortSignal): Promise<Span[]>;
  /**
   * As palavras de um trecho da trilha. `speech`, as falas do VAD nele: o Parakeet corta os pedaços entre
   * elas. `vocabulary`, os termos que ele prefere (ADR-0035).
   */
  transcribe(
    wavPath: string,
    window: Span,
    options: { model: string; prompt?: string; speech?: Span[]; threads?: number; vocabulary?: readonly string[] },
    signal: AbortSignal,
  ): Promise<Word[]>;
  /** Quanto o modelo leva para transcrever o trecho, em ms de processamento, sem contar a carga do modelo. */
  measure(wavPath: string, window: Span, model: string, signal: AbortSignal): Promise<number>;
}

export interface EchoInput {
  micPath: string;
  /** A trilha do sistema: o que saiu do alto-falante, a referência do eco. */
  systemPath: string;
  outPath: string;
  /** Quanto adiantar a referência antes do motor, em ms. Zero deixa o motor achar o atraso. */
  shiftMs: number;
}

/**
 * Cancelamento de eco por referência (ADR-0019): grava em `outPath` o microfone sem o som da
 * chamada, com o mesmo tamanho e o mesmo relógio do original.
 */
export interface EchoCanceller {
  cancel(input: EchoInput, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void>;
}

export interface DiarizeOptions {
  /** Quantas pessoas falam na trilha, quando se sabe; senão, o limiar de distância decide (ADR-0015). */
  speakers?: number;
  /** As falas do VAD: só elas vão para a diarização. */
  speech: Span[];
  /** Passa a redução de ruído antes de separar, quando ligada nas configurações. */
  denoise?: boolean;
  /** Do plano de trabalho da máquina (ADR-0027). */
  threads?: number;
}

/**
 * Quem fala quando numa trilha com várias vozes (ADR-0010, ADR-0015). Trocar de técnica é só um
 * adapter novo: o caso de uso só vê os turnos e os centroides.
 */
export interface Diarizer {
  /** O modelo de embedding: um centroide só se compara com outro do mesmo modelo (ADR-0028). */
  readonly model: string;
  /** Quantos bytes faltam baixar dos modelos. */
  missing(options: { denoise: boolean }): Promise<number>;
  /** Baixa o que falta dos modelos, conferindo o hash. `onProgress` vai de 0 a 1 e só é chamado se houver download. */
  prepare(options: { denoise: boolean }, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void>;
  /** Os turnos de cada falante, com o relógio da trilha, e o centroide de cada um. */
  diarize(wavPath: string, options: DiarizeOptions, signal: AbortSignal): Promise<Diarization>;
}

/** Um falante da diarização de uma reunião, esperando nome. O centroide é biométrico: fica só no `vozes.sqlite`. */
export interface SpeakerCluster {
  /** O id na transcrição, como `sistema:1`. */
  speaker: string;
  channel: VoiceChannel;
  /** O `Diarizer.model` que tirou o centroide. */
  model: string;
  centroid: number[];
}

export interface StoredVoice extends SavedVoice {
  /** Em quantas reuniões a voz foi confirmada acima do limiar alto: o peso do centroide na média. */
  meetings: number;
  updatedAt: string;
}

/**
 * As impressões de voz em `%APPDATA%/Lintel/vozes.sqlite`, fora das pastas de projeto e do git
 * (ADR-0015, ADR-0018): uma por pessoa e por canal (ADR-0019), e os centroides das reuniões que
 * ainda não tiveram os falantes nomeados.
 */
export interface VoiceStore {
  /** Troca os centroides guardados da reunião. `meeting` é a chave de `meetingKey`. */
  saveClusters(meeting: string, clusters: readonly SpeakerCluster[]): void;
  clusters(meeting: string): SpeakerCluster[];
  voices(): StoredVoice[];
  /** Cria a voz da pessoa no canal, ou troca o centroide da que já existe (mesmo nome, sem caixa). */
  saveVoice(voice: { name: string; channel: VoiceChannel; model: string; centroid: number[]; meetings: number; updatedAt: string }): void;
  deleteVoice(id: string): void;
  /** O que `run` grava entra todo ou não entra: um erro desfaz e segue para quem chamou. Não aninhe. */
  atomic(run: () => void): void;
}

/** O que a fila de jobs guarda da passada final de uma reunião. O modelo fica no checkpoint (ADR-0026). */
export interface TranscribeInput {
  projectDir: string;
  meetingId: string;
}

export interface TranscriptJob {
  id: string;
  state: string;
  progress: number;
  error: string | null;
  /** Só a transcrição rodando precisa do checkpoint para mostrar a etapa atual. */
  checkpoint: unknown;
}

/** A fila durável da transcrição (ADR-0021), separada da fila dos agentes. */
export interface TranscriptJobs {
  enqueue(input: TranscribeInput): void;
  /** O último job da reunião, ou null se ela nunca entrou na fila. */
  latest(projectDir: string, meetingId: string): TranscriptJob | null;
  retry(jobId: string): void;
}

/** O pedaço do job que o caso de uso enxerga. */
export interface TranscribeContext {
  readonly checkpoint: TranscribeCheckpoint | null;
  save(checkpoint: TranscribeCheckpoint, progress: number): void;
  readonly signal: AbortSignal;
}

export interface MeetingsDeps {
  files: MeetingFiles;
  git: MeetingCommits;
  /** A pasta de um projeto, pelo módulo projects. */
  projectDir(projectId: string): string;
  /** As pastas de todos os projetos, para recuperar gravações interrompidas ao abrir. */
  projectDirs(): string[];
  /** O prazo do áudio na ficha do projeto, em dias, ou null para nunca apagar (ADR-0032). */
  audioDays(projectId: string): Promise<number | null>;
  /** Os termos que a transcrição do projeto deve preferir (ADR-0035). */
  vocabulary(projectDir: string): Promise<readonly string[]>;
  prefs: { get(): RecordingPrefs; set(prefs: RecordingPrefs): void };
  recordings: Map<string, ActiveRecording>;
  clock: { now(): Date };
  transcriber: Transcriber;
  live: LiveTranscriber;
  echo: EchoCanceller;
  diarizer: Diarizer;
  voices: VoiceStore;
  voiceVault: VoiceVault;
  voiceFile: VoiceBackupFile;
  transcriptFile: TranscriptFile;
  recordingFile: RecordingFile;
  audioDecoding: AudioDecoding;
  /** A gravação escolhida de cada projeto, esperando a data. */
  pendingRecordings: Map<string, { path: string; seconds: number | null }>;
  /** A importação de gravação em curso: uma por vez. */
  recordingImport: { current: { projectDir: string; controller: AbortController; done: Promise<void> } | null };
  /** A transcrição escolhida em cada projeto, até a pessoa confirmar a data. */
  pendingImports: Map<string, Transcript>;
  transcripts: TranscriptJobs;
  /** O resultado do benchmark, nas configurações. Null até a primeira transcrição medir a máquina. */
  benchmark: { get(): WhisperBenchmark | null; set(result: WhisperBenchmark): void };
  /** O download adiantado dos modelos, ou null se ninguém pediu nesta abertura do app. */
  modelDownload: { current: ModelDownload | null };
  /** Se a redução de ruído (GTCRN) entra antes da diarização, nas configurações. */
  denoise(): boolean;
  /** Adianta a consulta dos núcleos físicos sem esperar pelo resultado (ADR-0027). */
  prewarmPhysicalCores?(): void;
  /** Perfil da máquina na hora de rodar a passada final (ADR-0027). */
  machine(): Promise<MachineInfo>;
  /** Notificação do Windows, para quando a transcrição termina com o app em segundo plano. */
  notify(title: string, body: string): void;
}
