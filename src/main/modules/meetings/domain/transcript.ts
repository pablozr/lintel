import type { MeetingMode, TranscriptLine, TranscriptSpeaker, TranscriptStatus, Track } from '../../../../shared/contracts';
import { formatClock } from './meeting';

/** Um trecho de áudio, em milissegundos desde o início da trilha. */
export interface Span {
  startMs: number;
  endMs: number;
}

/** Uma palavra do Whisper, já na linha do tempo da trilha. */
export interface Word extends Span {
  text: string;
}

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
 * Nesta fase o falante vem da trilha (ADR-0010). Na reunião online o microfone é você; na
 * presencial e na híbrida ele pega a sala inteira, e separar as vozes fica para a diarização (3b).
 */
export type Speaker = TranscriptSpeaker;

export interface TranscriptSegment extends Span {
  speaker: Speaker;
  track: Track;
  text: string;
  words: Word[];
}

export interface Transcript {
  model: string;
  segments: TranscriptSegment[];
}

/** O que a passada final guarda para retomar: o modelo, as janelas planejadas e as palavras de cada uma pronta. */
export interface TranscribeCheckpoint {
  stage: 'modelo' | 'eco' | 'medindo' | 'trechos';
  /** O modelo escolhido; vazio até o benchmark decidir. Checkpoints de antes do benchmark não têm. */
  model?: string;
  /** As janelas do microfone foram planejadas sobre `mic-sem-eco.wav`, e o Whisper lê dele. */
  echo?: boolean;
  windows: TranscriptWindow[] | null;
  /** `words[i]` são as palavras da janela `i`; o tamanho diz quantas já terminaram. */
  words: Word[][];
}

export const transcriptFiles = { json: 'transcricao.json', markdown: 'transcricao.md' } as const;

/** Uma janela do Whisper chega a 10 min: o processo fica curto e a retomada perde pouco. */
export const MAX_WINDOW_MS = 10 * 60_000;
/** Folga em volta da fala, para o Whisper não cortar a primeira e a última sílaba. */
const WINDOW_PAD_MS = 200;
/** Uma pausa deste tamanho, ou um ponto final, fecha a fala. */
const SEGMENT_GAP_MS = 1_000;
const MAX_SEGMENT_MS = 30_000;

const SPEAKER_LABEL: Record<Speaker, string> = { voce: 'Você', sala: 'Sala', outros: 'Outros' };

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
  const within = (at: number) => speech.find((s) => at >= s.startMs - WINDOW_PAD_MS && at <= s.endMs + WINDOW_PAD_MS);
  const distance = (s: Span, word: Span) => Math.max(0, s.startMs - word.endMs, word.startMs - s.endMs);
  return words.map((word) => {
    const span =
      within(word.startMs) ??
      within(word.endMs) ??
      speech.reduce((best, s) => (distance(s, word) < distance(best, word) ? s : best));
    const low = span.startMs - WINDOW_PAD_MS;
    const high = span.endMs + WINDOW_PAD_MS;
    const startMs = Math.min(Math.max(word.startMs, low), high);
    const endMs = Math.min(Math.max(word.endMs, startMs), high);
    return { ...word, startMs, endMs };
  });
}

/** As palavras de uma trilha viram falas: uma pausa longa, um ponto final ou 30 s fecham a fala. */
export function segmentWords(track: Track, speaker: Speaker, words: readonly Word[]): TranscriptSegment[] {
  const segments: TranscriptSegment[] = [];
  let current: Word[] = [];
  const close = () => {
    if (current.length === 0) return;
    const text = current.map((w) => w.text).join('').replace(/\s+/g, ' ').trim();
    const first = current[0]!;
    const last = current[current.length - 1]!;
    segments.push({ startMs: first.startMs, endMs: last.endMs, speaker, track, text, words: current });
    current = [];
  };
  for (const word of [...words].sort((a, b) => a.startMs - b.startMs)) {
    const first = current[0];
    const last = current[current.length - 1];
    if (
      last &&
      (word.startMs - last.endMs >= SEGMENT_GAP_MS ||
        /[.?!…]["”']?$/.test(last.text.trim()) ||
        word.endMs - first!.startMs > MAX_SEGMENT_MS)
    )
      close();
    current.push(word);
  }
  close();
  return segments;
}

/** As falas das trilhas juntas, na ordem em que começaram. */
export function buildTranscript(
  model: string,
  mode: MeetingMode,
  windows: readonly TranscriptWindow[],
  words: readonly Word[][],
): Transcript {
  const byTrack = new Map<Track, Word[]>();
  windows.forEach((window, i) => {
    const list = byTrack.get(window.track) ?? [];
    list.push(...(window.speech ? snapWords(words[i] ?? [], window.speech) : (words[i] ?? [])));
    byTrack.set(window.track, list);
  });
  const segments = [...byTrack].flatMap(([track, list]) => segmentWords(track, speakerFor(mode, track), list));
  return { model, segments: segments.sort((a, b) => a.startMs - b.startMs) };
}

/** O `transcricao.json`, com chaves em português como o resto da pasta da reunião. */
export function transcriptJson(transcript: Transcript): string {
  const data = {
    versao: 1,
    modelo: transcript.model,
    segmentos: transcript.segments.map((s) => ({
      inicioMs: s.startMs,
      fimMs: s.endMs,
      falante: s.speaker,
      trilha: s.track,
      texto: s.text,
      palavras: s.words.map((w) => ({ inicioMs: w.startMs, fimMs: w.endMs, texto: w.text.trim() })),
    })),
  };
  return `${JSON.stringify(data, null, 2)}\n`;
}

/** As falas do `transcricao.json`, para a tela. Um arquivo estragado ou de outra versão não tem falas. */
export function parseTranscriptJson(text: string): TranscriptLine[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  const segments = (data as { segmentos?: unknown } | null)?.segmentos;
  if (!Array.isArray(segments)) return [];
  return segments.flatMap((s: unknown) => {
    const { inicioMs, fimMs, falante, texto, palavras } = (s ?? {}) as Record<string, unknown>;
    if (typeof inicioMs !== 'number' || typeof fimMs !== 'number' || typeof texto !== 'string') return [];
    if (!(typeof falante === 'string' && falante in SPEAKER_LABEL)) return [];
    const words = (Array.isArray(palavras) ? palavras : []).flatMap((p: unknown) => {
      const { inicioMs: start, fimMs: end, texto: text } = (p ?? {}) as Record<string, unknown>;
      return typeof start === 'number' && typeof end === 'number' && typeof text === 'string'
        ? [{ start: start / 1000, end: end / 1000, text }]
        : [];
    });
    return [{ speaker: falante as Speaker, start: inicioMs / 1000, end: fimMs / 1000, text: texto, words }];
  });
}

/** O `transcricao.md`: falas seguidas do mesmo falante viram um parágrafo. */
export function transcriptMarkdown(meetingId: string, transcript: Transcript): string {
  const blocks: string[] = [];
  let previous: Speaker | null = null;
  for (const segment of transcript.segments) {
    if (segment.speaker !== previous)
      blocks.push(`**${SPEAKER_LABEL[segment.speaker]}** \`${formatClock(segment.startMs / 1000)}\`\n\n${segment.text}`);
    else blocks[blocks.length - 1] += ` ${segment.text}`;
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
        stage === 'modelo' ? 'baixando' : stage === 'eco' ? 'removendo-eco' : stage === 'medindo' ? 'medindo' : 'transcrevendo';
      return { state, progress: job.progress, error: null };
    }
    default:
      return { state: 'na-fila', progress: job.progress, error: null };
  }
}
