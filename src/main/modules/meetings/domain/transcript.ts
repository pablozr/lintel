import type {
  MeetingMode,
  TranscriptLine,
  TranscriptSpeaker,
  TranscriptSpeakerInfo,
  TranscriptStatus,
  Track,
} from '../../../../shared/contracts';
import { formatClock } from './meeting';
import { joinWords, type Span, type Word } from './span';
import { assignSpeakers, speakerId, type SpeakerTurn } from './speakers';

export type { Span, Word } from './span';

/** Um trecho de uma trilha que vira uma chamada do `whisper-cli`. */
export interface TranscriptWindow extends Span {
  track: Track;
  /**
   * As falas do VAD dentro da janela. O Whisper estica a palavra antes e a depois de um silêncio
   * longo por cima dele; elas voltam para a fala (`snapWords`). Checkpoints antigos não têm.
   */
  speech?: Span[];
}

/**
 * O falante vem da trilha (ADR-0010) quando ela tem uma voz só: na online o microfone é você.
 * Na trilha com várias vozes, vem da diarização (3b), com um id por trilha como `sistema:1`.
 */
export type Speaker = TranscriptSpeaker;

/** Uma palavra que já sabe o dono, para a fala fechar quando ele muda. */
export interface SpeakerWordInput extends Word {
  speaker?: Speaker;
  overlap?: boolean;
}

export interface TranscriptSegment extends Span {
  speaker: Speaker;
  track: Track;
  text: string;
  words: Word[];
  /** Outro falante falava ao mesmo tempo (ADR-0015). */
  overlap?: boolean;
}

export interface Transcript {
  model: string;
  segments: TranscriptSegment[];
  /** Os nomes dados aos falantes da diarização (`sistema:1` = Ana). Quem não tem nome fica de fora. */
  names?: Record<Speaker, string>;
}

/** O que a passada final guarda para retomar: o modelo, as janelas planejadas e as palavras de cada uma pronta. */
export interface TranscribeCheckpoint {
  stage: 'modelo' | 'eco' | 'medindo' | 'trechos' | 'falantes';
  /** O modelo escolhido; vazio até o benchmark decidir. Checkpoints de antes do benchmark não têm. */
  model?: string;
  /** As janelas do microfone foram planejadas sobre `mic-sem-eco.wav`, e o Whisper lê dele. */
  echo?: boolean;
  windows: TranscriptWindow[] | null;
  /** O microfone ainda está no cancelamento de eco: as janelas dele entram no fim de `windows` quando ele termina. */
  micPending?: boolean;
  /** `words[i]` são as palavras da janela `i`; o tamanho diz quantas já terminaram. */
  words: Word[][];
  /**
   * Os turnos da diarização de cada trilha que já passou por ela. Os centroides não vêm para cá:
   * são biométricos e vão direto para o `vozes.sqlite` (ADR-0018).
   */
  speakers?: Partial<Record<Track, SpeakerTurn[]>>;
}

export const transcriptFiles = {
  json: 'transcricao.json',
  markdown: 'transcricao.md',
  /** Marca que o `.json` mudou e o `.md`, que sai dele, ainda não. A extensão já fica fora do git. */
  pending: 'transcricao.lintel-tmp',
} as const;

/** Uma janela do Whisper chega a 10 min: o processo fica curto e a retomada perde pouco. */
export const MAX_WINDOW_MS = 10 * 60_000;
/** Folga em volta da fala, para o Whisper não cortar a primeira e a última sílaba. */
const WINDOW_PAD_MS = 200;
/** Uma pausa deste tamanho, ou um ponto final, fecha a fala. */
const SEGMENT_GAP_MS = 1_000;
const MAX_SEGMENT_MS = 30_000;

const TRACK_SPEAKERS: Record<string, string> = { voce: 'Você', sala: 'Sala', outros: 'Outros' };
const DIARIZED = /^(mic|sistema):(\d+)$/;

export function isDiarizedSpeaker(id: Speaker): boolean {
  return DIARIZED.test(id);
}

function isSpeaker(value: unknown): value is Speaker {
  return typeof value === 'string' && (value in TRACK_SPEAKERS || DIARIZED.test(value));
}

/** A trilha de onde o falante vem, e o número dele na diarização (null para os falantes da trilha). */
function parseSpeaker(id: Speaker, track: Track): { track: Track; number: number | null } {
  const match = DIARIZED.exec(id);
  return match ? { track: match[1] as Track, number: Number(match[2]) } : { track, number: null };
}

export function speakerFor(mode: MeetingMode, track: Track): Speaker {
  if (track === 'sistema') return 'outros';
  return mode === 'online' ? 'voce' : 'sala';
}

/** A saída do `whisper-vad-speech-segments`: `Speech segment 0: start = 10.00, end = 96.00`, em centésimos. */
export function parseVadOutput(stdout: string): Span[] {
  const spans: Span[] = [];
  for (const match of stdout.matchAll(/Speech segment \d+: start = ([\d.]+), end = ([\d.]+)/g)) {
    spans.push({ startMs: Math.round(Number(match[1]) * 10), endMs: Math.round(Number(match[2]) * 10) });
  }
  return spans;
}

/**
 * Junta as falas do VAD em janelas de até `maxMs`, cortadas sempre no silêncio entre duas falas.
 * Uma fala sozinha mais longa que isso é partida em pedaços de `maxMs`.
 */
export function planWindows(track: Track, spans: readonly Span[], durationMs: number, maxMs = MAX_WINDOW_MS): TranscriptWindow[] {
  const windows: TranscriptWindow[] = [];
  let current: Span | null = null;
  let speech: Span[] = [];
  const close = () => {
    if (!current) return;
    windows.push({
      track,
      startMs: Math.max(0, current.startMs - WINDOW_PAD_MS),
      endMs: Math.min(durationMs, current.endMs + WINDOW_PAD_MS),
      speech,
    });
    current = null;
    speech = [];
  };
  for (const span of spans) {
    if (span.endMs <= span.startMs) continue;
    if (current && span.endMs - current.startMs <= maxMs) {
      current.endMs = span.endMs;
      speech.push({ ...span });
      continue;
    }
    close();
    let start = span.startMs;
    while (span.endMs - start > maxMs) {
      current = { startMs: start, endMs: start + maxMs };
      speech = [{ ...current }];
      close();
      start += maxMs;
    }
    current = { startMs: start, endMs: span.endMs };
    speech = [{ ...current }];
  }
  close();
  return windows;
}

/**
 * As palavras do `whisper-cli -ml 1 -sow -oj`, com os tempos somados ao início da janela.
 * Ficam de fora os itens vazios e as marcas como `[MÚSICA]`, que não são fala.
 */
export function parseWhisperJson(json: unknown, offsetMs: number): Word[] {
  const items = (json as { transcription?: unknown } | null)?.transcription;
  if (!Array.isArray(items)) throw new Error('O Whisper não devolveu a transcrição.');
  const words: Word[] = [];
  for (const item of items as { offsets?: { from?: unknown; to?: unknown }; text?: unknown }[]) {
    const text = typeof item.text === 'string' ? item.text : '';
    const { from, to } = item.offsets ?? {};
    if (!text.trim() || /^\s*[[(].*[\])]\s*$/.test(text)) continue;
    if (typeof from !== 'number' || typeof to !== 'number') continue;
    words.push({ startMs: from + offsetMs, endMs: to + offsetMs, text });
  }
  return words;
}

/**
 * Prende cada palavra na fala do VAD onde ela está: a que contém o início da palavra, senão a
 * que contém o fim, senão a mais próxima. O início vem primeiro porque o Whisper costuma esticar o
 * fim de uma palavra até a fala seguinte. Numa janela com um silêncio longo no meio, o Whisper
 * marca a última palavra antes dele e a primeira depois como se durassem o silêncio inteiro; sem
 * isso, clicar na fala pulava para o meio do silêncio e o silêncio não separava as falas.
 */
export function snapWords(words: readonly Word[], speech: readonly Span[]): Word[] {
  if (speech.length === 0) return [...words];
  // Procura o primeiro fim que ainda alcança a palavra, inclusive na folga de
  // duas falas vizinhas. Checkpoints antigos podem trazer fins fora de ordem.
  const ordered = speech.every((span, i) => {
    const previous = speech[i - 1];
    return !previous || (previous.startMs <= span.startMs && previous.endMs <= span.endMs);
  });
  const findPaddedSpeech = (at: number) => {
    if (!ordered) return speech.find((s) => at >= s.startMs - WINDOW_PAD_MS && at <= s.endMs + WINDOW_PAD_MS);
    let first = 0;
    let limit = speech.length;
    while (first < limit) {
      const mid = Math.floor((first + limit) / 2);
      const paddedEnd = speech[mid]!.endMs + WINDOW_PAD_MS;
      if (paddedEnd < at) first = mid + 1;
      else limit = mid;
    }
    const span = speech[first];
    return span && at >= span.startMs - WINDOW_PAD_MS ? span : undefined;
  };
  const distance = (s: Span, word: Span) => Math.max(0, s.startMs - word.endMs, word.startMs - s.endMs);
  return words.map((word) => {
    const span =
      findPaddedSpeech(word.startMs) ??
      findPaddedSpeech(word.endMs) ??
      speech.reduce((best, s) => (distance(s, word) < distance(best, word) ? s : best));
    const low = span.startMs - WINDOW_PAD_MS;
    const high = span.endMs + WINDOW_PAD_MS;
    const startMs = Math.min(Math.max(word.startMs, low), high);
    const endMs = Math.min(Math.max(word.endMs, startMs), high);
    return { ...word, startMs, endMs };
  });
}

/**
 * As palavras de uma trilha viram falas: uma pausa longa, um ponto final, 30 s ou a troca de
 * falante fecham a fala. A palavra sem dono é de `speaker`.
 */
export function segmentWords(track: Track, speaker: Speaker, words: readonly SpeakerWordInput[]): TranscriptSegment[] {
  const segments: TranscriptSegment[] = [];
  let current: SpeakerWordInput[] = [];
  const close = () => {
    if (current.length === 0) return;
    const text = joinWords(current);
    const first = current[0]!;
    const last = current[current.length - 1]!;
    const segment: TranscriptSegment = {
      startMs: first.startMs,
      endMs: last.endMs,
      speaker: first.speaker ?? speaker,
      track,
      text,
      words: current.map(({ startMs, endMs, text: word }) => ({ startMs, endMs, text: word })),
    };
    if (current.some((w) => w.overlap)) segment.overlap = true;
    segments.push(segment);
    current = [];
  };
  for (const word of [...words].sort((a, b) => a.startMs - b.startMs)) {
    const first = current[0];
    const last = current[current.length - 1];
    if (
      last &&
      ((word.speaker ?? speaker) !== (last.speaker ?? speaker) ||
        word.startMs - last.endMs >= SEGMENT_GAP_MS ||
        /[.?!…]["”']?$/.test(last.text.trim()) ||
        word.endMs - first!.startMs > MAX_SEGMENT_MS)
    )
      close();
    current.push(word);
  }
  close();
  return segments;
}

/**
 * As falas das trilhas juntas, na ordem em que começaram. Numa trilha que passou pela
 * diarização (`turns`), cada palavra vai para o falante que mais fala por cima dela.
 */
export function buildTranscript(
  model: string,
  mode: MeetingMode,
  windows: readonly TranscriptWindow[],
  words: readonly Word[][],
  turns: Partial<Record<Track, readonly SpeakerTurn[]>> = {},
): Transcript {
  const byTrack = new Map<Track, Word[]>();
  windows.forEach((window, i) => {
    const list = byTrack.get(window.track) ?? [];
    list.push(...(window.speech ? snapWords(words[i] ?? [], window.speech) : (words[i] ?? [])));
    byTrack.set(window.track, list);
  });
  // As trilhas sempre na mesma ordem, o microfone antes: a ordem das janelas no plano muda com o eco.
  const tracks = [...byTrack].sort(([a], [b]) => a.localeCompare(b));
  const segments = tracks.flatMap(([track, list]) => {
    const trackTurns = turns[track];
    const labeled: SpeakerWordInput[] = trackTurns
      ? assignSpeakers(list, trackTurns).map((w) => ({ ...w, speaker: speakerId(track, w.speaker) }))
      : list;
    return segmentWords(track, speakerFor(mode, track), labeled);
  });
  return { model, segments: segments.sort((a, b) => a.startMs - b.startMs) };
}

/**
 * O nome que a tela mostra. Sem nome dado, o falante da diarização é "Falante 2"; na híbrida,
 * com as duas trilhas separadas, "Na sala 1" e "Na chamada 2" dizem de onde a voz vem.
 */
export function speakerLabel(id: Speaker, ids: readonly Speaker[], names: Readonly<Record<Speaker, string>> = {}): string {
  const name = names[id];
  if (name) return name;
  if (id in TRACK_SPEAKERS) return TRACK_SPEAKERS[id]!;
  const { track, number } = parseSpeaker(id, 'mic');
  const n = (number ?? 0) + 1;
  const tracks = new Set(ids.filter((s) => DIARIZED.test(s)).map((s) => parseSpeaker(s, 'mic').track));
  if (tracks.size > 1) return track === 'mic' ? `Na sala ${n}` : `Na chamada ${n}`;
  return `Falante ${n}`;
}

/** Os falantes da transcrição na ordem em que falaram pela primeira vez, sem as sugestões. */
export function transcriptSpeakers(transcript: Transcript): TranscriptSpeakerInfo[] {
  const seen = new Map<Speaker, Track>();
  for (const segment of transcript.segments) if (!seen.has(segment.speaker)) seen.set(segment.speaker, segment.track);
  const ids = [...seen.keys()];
  return [...seen].map(([id, track]) => ({
    id,
    track,
    label: speakerLabel(id, ids, transcript.names),
    name: transcript.names?.[id] ?? null,
    nameable: DIARIZED.test(id),
    suggestion: null,
  }));
}

/** O `transcricao.json`, com chaves em português como o resto da pasta da reunião. */
export function transcriptJson(transcript: Transcript): string {
  // `falantes`: cada falante da diarização com o nome dado, ou null. A versão 1 não tinha.
  const diarized = [...new Set(transcript.segments.map((s) => s.speaker).filter((id) => DIARIZED.test(id)))];
  const data = {
    versao: 2,
    modelo: transcript.model,
    falantes: Object.fromEntries(diarized.map((id) => [id, transcript.names?.[id] ?? null])),
    segmentos: transcript.segments.map((s) => ({
      inicioMs: s.startMs,
      fimMs: s.endMs,
      falante: s.speaker,
      trilha: s.track,
      texto: s.text,
      ...(s.overlap ? { sobreposicao: true } : {}),
      palavras: s.words.map((w) => ({ inicioMs: w.startMs, fimMs: w.endMs, texto: w.text.trim() })),
    })),
  };
  return `${JSON.stringify(data, null, 2)}\n`;
}

/** O arquivo guarda cada palavra sem o espaço de antes. Ele volta de onde a palavra está no texto da fala. */
function restoreSpaces(words: Word[], text: string): void {
  let from = 0;
  for (const word of words) {
    const at = text.indexOf(word.text, from);
    if (at === -1 || at === 0 || /\s/.test(text[at - 1]!)) word.text = ` ${word.text}`;
    if (at !== -1) from = at + word.text.trim().length;
  }
}

/**
 * O `transcricao.json` de volta, da versão 1 ou da 2, para dar nome aos falantes e reescrever.
 * Um arquivo estragado é null; uma fala com campo faltando fica de fora.
 */
export function readTranscriptJson(text: string, { strict = false } = {}): Transcript | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const { modelo, segmentos, falantes } = (data ?? {}) as Record<string, unknown>;
  if (!Array.isArray(segmentos)) return null;
  const segments = segmentos.flatMap((s: unknown): TranscriptSegment[] => {
    const { inicioMs, fimMs, falante, trilha, texto, palavras, sobreposicao } = (s ?? {}) as Record<string, unknown>;
    if (typeof inicioMs !== 'number' || typeof fimMs !== 'number' || typeof texto !== 'string') return [];
    if (!isSpeaker(falante)) return [];
    const track: Track = trilha === 'mic' || trilha === 'sistema' ? trilha : parseSpeaker(falante, falante === 'outros' ? 'sistema' : 'mic').track;
    const words = (Array.isArray(palavras) ? palavras : []).flatMap((p: unknown) => {
      const { inicioMs: startMs, fimMs: endMs, texto: word } = (p ?? {}) as Record<string, unknown>;
      return typeof startMs === 'number' && typeof endMs === 'number' && typeof word === 'string'
        ? [{ startMs, endMs, text: word }]
        : [];
    });
    restoreSpaces(words, texto);
    const segment: TranscriptSegment = { startMs: inicioMs, endMs: fimMs, speaker: falante, track, text: texto, words };
    if (sobreposicao === true) segment.overlap = true;
    return [segment];
  });
  // Para apagar o áudio, uma leitura parcial não basta (ADR-0032).
  if (strict) {
    if (!segments.length || segments.length !== segmentos.length) return null;
    if (segments.some((s) => !s.text.trim() || s.startMs < 0 || s.endMs < s.startMs)) return null;
  }
  const names: Record<Speaker, string> = {};
  for (const [id, name] of Object.entries((falantes ?? {}) as Record<string, unknown>))
    if (isSpeaker(id) && typeof name === 'string' && name.trim()) names[id] = name.trim();
  return { model: typeof modelo === 'string' ? modelo : '', segments, names };
}

export function transcriptLine(segment: TranscriptSegment): TranscriptLine {
  const line: TranscriptLine = {
    speaker: segment.speaker,
    start: segment.startMs / 1000,
    end: segment.endMs / 1000,
    text: segment.text,
    words: segment.words.map((w) => ({ start: w.startMs / 1000, end: w.endMs / 1000, text: w.text })),
  };
  if (segment.overlap) line.overlap = true;
  return line;
}

/**
 * A fala é texto, inclusive a de um arquivo importado: sem isto, `<img>`, `![](…)` ou `# ` virariam
 * marcação em quem abre o `.md` fora do app. `parseMarkdown` desfaz o escape.
 * O `<` vira entidade, não barra: colada numa URL, a barra entra no link do GitHub e o `<` volta a valer.
 */
function escapeMarkdown(text: string): string {
  return text
    .replace(/&(?=#?\w+;)/g, '&amp;')
    .replaceAll('<', '&lt;')
    .replace(/[\\[`]/g, '\\$&')
    .replace(/^(\s*)([#>~]|[-+*_=](?=[-*_=\s]|$))/gm, '$1\\$2')
    .replace(/^(\s*\d+)([.)])(?=\s|$)/gm, '$1\\$2');
}

/** O `transcricao.md`: falas seguidas do mesmo falante viram um parágrafo, com o nome dado a ele. */
export function transcriptMarkdown(meetingId: string, transcript: Transcript): string {
  const ids = [...new Set(transcript.segments.map((s) => s.speaker))];
  const blocks: string[] = [];
  let previous: Speaker | null = null;
  for (const segment of transcript.segments) {
    const label = escapeMarkdown(speakerLabel(segment.speaker, ids, transcript.names));
    const text = escapeMarkdown(segment.text);
    if (segment.speaker !== previous)
      blocks.push(`**${label}** \`${formatClock(segment.startMs / 1000)}\`\n\n${text}`);
    else blocks[blocks.length - 1] += ` ${text}`;
    previous = segment.speaker;
  }
  const body = blocks.length ? blocks.join('\n\n') : '_Nenhuma fala detectada._';
  return `# Transcrição da reunião ${meetingId}\n\n${body}\n`;
}

/** O estado que a lista mostra, a partir do job da passada final e do arquivo no disco. */
export function transcriptStatus(
  job: { state: string; progress: number; error: string | null; checkpoint: unknown } | null,
  hasFile: boolean,
): TranscriptStatus | null {
  if (!job) return hasFile ? { state: 'pronta', progress: 1, error: null } : null;
  switch (job.state) {
    case 'pronto':
      return { state: 'pronta', progress: 1, error: null };
    case 'falhou':
      return { state: 'falhou', progress: job.progress, error: job.error };
    case 'rodando': {
      const stage = (job.checkpoint as TranscribeCheckpoint | null)?.stage;
      const state =
        stage === 'modelo'
          ? 'baixando'
          : stage === 'eco'
            ? 'removendo-eco'
            : stage === 'medindo'
              ? 'medindo'
              : stage === 'falantes'
                ? 'separando-falantes'
                : 'transcrevendo';
      return { state, progress: job.progress, error: null };
    }
    default:
      return { state: 'na-fila', progress: job.progress, error: null };
  }
}

/** Uma fala para citar como origem: o tempo como a ata e os requisitos escrevem, o falante e o texto. */
export interface QuotableSegment {
  clock: string;
  speaker: string;
  text: string;
}

/**
 * As falas do `transcricao.json` com o tempo em `mm:ss` (o começo, arredondado para baixo) e o
 * falante como o `transcricao.md` mostra. Arquivo estragado: null.
 */
export function quotableSegments(text: string): QuotableSegment[] | null {
  const transcript = readTranscriptJson(text);
  if (!transcript) return null;
  const ids = [...new Set(transcript.segments.map((s) => s.speaker))];
  return transcript.segments.map((s) => ({
    clock: formatClock(s.startMs / 1000),
    speaker: speakerLabel(s.speaker, ids, transcript.names),
    text: s.text,
  }));
}
