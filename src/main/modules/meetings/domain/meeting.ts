import type { MeetingMode, MeetingNote, MeetingSummary, TranscriptStatus, Track } from '../../../../shared/contracts';

/** A ficha da reunião, em `reunioes/<id>/meta.yaml` (entra no git; o áudio não, ADR-0018). */
export interface MeetingMeta {
  id: string;
  mode: MeetingMode;
  headphones: boolean;
  micLabel: string;
  startedAt: string;
  endedAt: string | null;
  durationSec: number;
  interrupted: boolean;
  /**
   * Quantas pessoas falam em cada trilha, quando se sabe: vai para o clustering da diarização no
   * lugar do limiar (ADR-0015). Escrito à mão no `meta.yaml`, como `speakers: { sistema: 3 }`.
   */
  speakers?: Partial<Record<Track, number>>;
  /** A reunião fictícia que vem com o app: nunca teve áudio. */
  example?: boolean;
  /**
   * A reunião foi importada: `vtt`, de uma transcrição pronta, sem áudio; `audio`, de uma gravação
   * pronta, convertida para `mic.wav`. O arquivo original não é copiado.
   */
  importedFrom?: 'vtt' | 'audio';
}

/** Um pedaço gravado, para o `captura.json` medir a deriva entre o contador e o relógio (ADR-0019). */
export interface CaptureEntry {
  sample: number;
  perfNow: number;
}

export const MEETINGS_FOLDER = 'reunioes';

export const meetingFiles = {
  meta: 'meta.yaml',
  capture: 'captura.json',
  notes: 'notas.md',
  track: (track: Track) => `${track}.wav`,
  /** O microfone depois do cancelamento de eco (ADR-0019). O original fica, para refazer com outro ajuste. */
  micWithoutEcho: 'mic-sem-eco.wav',
  /** Marca uma importação de gravação em curso: sem ficha, a pasta é sobra e sai na próxima abertura. */
  importing: 'importacao.part',
} as const;

/** Recusa um id que sairia de `reunioes/` (ele vem do renderer). */
export function assertMeetingId(meetingId: string): void {
  if (!meetingId || meetingId.includes('/') || meetingId.includes('\\') || meetingId.startsWith('.'))
    throw new Error(`Reunião inválida: ${meetingId}`);
}

/** Presencial não tem chamada: só o microfone grava. */
export function tracksFor(mode: MeetingMode): Track[] {
  return mode === 'presencial' ? ['mic'] : ['mic', 'sistema'];
}

/** Pasta da reunião pela hora local de início, como `2026-12-17-1430`, com sufixo se já existir. */
export function meetingFolder(start: Date, taken: readonly string[]): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const base =
    `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}` +
    `-${pad(start.getHours())}${pad(start.getMinutes())}`;
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/** O começo que `meetingFolder` escreveu no nome da pasta, ou null se o nome não é dela. */
function folderStart(folder: string): Date | null {
  const match = /^((\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d))(?:-\d+)?$/.exec(folder);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(2).map(Number) as [number, number, number, number, number];
  const start = new Date(year, month - 1, day, hour, minute);
  return meetingFolder(start, []) === match[1] ? start : null;
}

/** A ficha de uma gravação que a perdeu, com o que sobrou dela, o nome da pasta e as trilhas. Null se ela não é desta pasta. */
export function rebuildMeta(folder: string, left: Partial<MeetingMeta>, tracks: readonly Track[]): MeetingMeta | null {
  const startedAt = left.startedAt ?? folderStart(folder)?.toISOString();
  if (!startedAt || !Number.isFinite(Date.parse(startedAt)) || (left.id ?? folder) !== folder) return null;
  // Na ordem da ficha que o app grava: é por ela que uma escrita cortada se reconhece.
  return {
    id: folder,
    mode: tracks.includes('sistema') ? 'online' : 'presencial',
    headphones: false,
    micLabel: '',
    startedAt,
    endedAt: null,
    durationSec: 0,
    interrupted: false,
    ...left,
  };
}

/** `mm:ss`, ou `h:mm:ss` passando de uma hora. */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** As notas digitadas durante a gravação, cada linha com o tempo em que foi escrita. */
export function notesMarkdown(meetingId: string, notes: readonly MeetingNote[]): string {
  const lines = notes.filter((n) => n.text.trim()).map((n) => `- \`${formatClock(n.at)}\` ${n.text.trim()}`);
  return `# Notas da reunião ${meetingId}\n\n${lines.join('\n')}\n`;
}

/**
 * As notas de volta do `notas.md`, para aparecerem na transcrição no tempo em que foram escritas.
 * O arquivo é do usuário: uma linha que ele editou sem o tempo na frente fica de fora.
 */
export function parseNotesMarkdown(text: string): MeetingNote[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const match = /^\s*[-*]\s+`(?:(\d+):)?(\d{1,2}):(\d{2})`\s+(.+)$/.exec(line);
    if (!match) return [];
    const [, h, m, s, note] = match;
    return [{ at: Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s), text: (note ?? '').trim() }];
  });
}

export function toSummary(meta: MeetingMeta, audio: Track[], transcript: TranscriptStatus | null = null): MeetingSummary {
  return {
    id: meta.id,
    mode: meta.mode,
    headphones: meta.headphones,
    startedAt: meta.startedAt,
    endedAt: meta.endedAt,
    durationSec: meta.durationSec,
    interrupted: meta.interrupted,
    audio,
    transcript,
    ...(meta.example ? { example: true } : {}),
    ...(meta.importedFrom ? { importedFrom: meta.importedFrom } : {}),
  };
}

export const commitMessage = {
  example: (id: string) => `reunioes: traz a reunião de exemplo ${id}`,
  importTranscript: (id: string) => `reunioes: importa a transcrição ${id}`,
  importRecording: (id: string) => `reunioes: importa a gravação ${id}`,
  record: (id: string) => `reunioes: grava ${id}`,
  recover: (id: string) => `reunioes: recupera ${id}, gravação interrompida`,
  transcribe: (id: string) => `reunioes: transcreve ${id}`,
  correct: (id: string) => `reunioes: corrige a transcrição de ${id}`,
  nameSpeakers: (id: string) => `reunioes: dá nome aos falantes de ${id}`,
} as const;

/** Se o áudio de uma reunião que acabou em `endedAt` já passou do prazo (ADR-0032). Data ilegível nunca vence. */
export function audioExpired(endedAt: string, days: number, now: Date): boolean {
  return now.getTime() - Date.parse(endedAt) >= days * 24 * 60 * 60_000;
}
