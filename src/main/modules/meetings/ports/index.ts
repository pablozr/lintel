import type { RecordingPrefs, Track } from '../../../../shared/contracts';
import type { CaptureEntry, MeetingMeta } from '../domain/meeting';

/** Uma trilha WAV sendo gravada. O cabeçalho é atualizado a cada pedaço: uma queda perde só o último. */
export interface TrackWriter {
  append(pcm: Uint8Array): Promise<void>;
  /** Bytes de áudio gravados até agora, sem o cabeçalho. */
  readonly dataBytes: number;
  close(): Promise<void>;
}

/** Os arquivos de uma reunião em `reunioes/<id>/`. */
export interface MeetingFiles {
  /** As pastas de reunião que já existem. */
  folders(meetingsDir: string): Promise<string[]>;
  readMeta(dir: string): Promise<MeetingMeta | null>;
  writeMeta(dir: string, meta: MeetingMeta): Promise<void>;
  /** Cria a pasta e a trilha do zero, só com o cabeçalho. */
  openTrack(path: string): Promise<TrackWriter>;
  /** Acerta o cabeçalho pelo tamanho do arquivo. Devolve os bytes de áudio, ou null se a trilha não existe. */
  repairTrack(path: string): Promise<number | null>;
  /** As trilhas com WAV no disco. */
  audioTracks(dir: string): Promise<Track[]>;
  writeCapture(dir: string, entries: readonly CaptureEntry[]): Promise<void>;
  writeText(path: string, text: string): Promise<void>;
  /** Apaga os WAVs; ficha, notas e transcrição continuam. */
  deleteAudio(dir: string): Promise<void>;
}

/** Commit da pasta da reunião no git do projeto. O .gitignore já tira o áudio (ADR-0018). */
export interface MeetingCommits {
  /** `paths` relativos à pasta do projeto, como `reunioes/2026-12-17-1430`. */
  commit(projectDir: string, paths: readonly string[], message: string): Promise<void>;
}

/** Uma gravação em andamento, só na memória do main. */
export interface ActiveRecording {
  projectDir: string;
  dir: string;
  meta: MeetingMeta;
  writers: Partial<Record<Track, TrackWriter>>;
  capture: CaptureEntry[];
}

export interface MeetingsDeps {
  files: MeetingFiles;
  git: MeetingCommits;
  /** A pasta de um projeto, pelo módulo projects. */
  projectDir(projectId: string): string;
  /** As pastas de todos os projetos, para recuperar gravações interrompidas ao abrir. */
  projectDirs(): string[];
  prefs: { get(): RecordingPrefs; set(prefs: RecordingPrefs): void };
  recordings: Map<string, ActiveRecording>;
  clock: { now(): Date };
}
