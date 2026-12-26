import type { MeetingMode, Track, VoiceChannel } from '../../../../shared/contracts';
import type { Span, Word } from './span';

/** Um trecho em que um falante da diarização está falando, em ms desde o início da trilha. */
export interface SpeakerTurn extends Span {
  /** O número do cluster, só válido dentro da trilha. */
  speaker: number;
}

/** O que a diarização de uma trilha devolve: os turnos e a média dos embeddings de cada cluster. */
export interface Diarization {
  turns: SpeakerTurn[];
  /** `centroids[n]` é o centroide do falante `n`. Dado biométrico: fica fora da pasta do projeto (ADR-0018). */
  centroids: Record<number, number[]>;
}

/** Uma palavra já com o dono. `overlap`: outro falante estava ativo ao mesmo tempo. */
export interface SpeakerWord extends Word {
  speaker: number;
  overlap: boolean;
}

/**
 * Qual trilha tem várias vozes (ADR-0010): na online o microfone é você, e a chamada se separa;
 * na presencial o microfone pega a sala inteira; na híbrida, as duas.
 */
export function diarizedTracks(mode: MeetingMode, tracks: readonly Track[]): Track[] {
  const wanted: Track[] = mode === 'online' ? ['sistema'] : mode === 'presencial' ? ['mic'] : ['mic', 'sistema'];
  return wanted.filter((t) => tracks.includes(t));
}

/** Falantes de trilhas diferentes nunca são a mesma pessoa: o id leva a trilha, como `sistema:1`. */
export function speakerId(track: Track, speaker: number): string {
  return `${track}:${speaker}`;
}

/** A voz pela chamada e pelo microfone de mesa geram embeddings diferentes: um centroide por canal (ADR-0019). */
export function channelOf(track: Track): VoiceChannel {
  return track === 'sistema' ? 'sistema' : 'microfone';
}

function overlapMs(a: Span, b: Span): number {
  return Math.max(0, Math.min(a.endMs, b.endMs) - Math.max(a.startMs, b.startMs));
}

function gapMs(a: Span, b: Span): number {
  return Math.max(0, a.startMs - b.endMs, b.startMs - a.endMs);
}

function inTimeOrder(spans: readonly Span[]): boolean {
  return spans.every((span, i) => {
    const validInterval = span.startMs <= span.endMs;
    const orderedStart = i === 0 || spans[i - 1]!.startMs <= span.startMs;
    return validInterval && orderedStart;
  });
}

/**
 * Cada palavra vai para o falante com mais tempo de fala por cima dela (o `assign_word_speakers`
 * do WhisperX, ADR-0015); a que cai num buraco entre turnos vai para o turno mais próximo. Se
 * outro falante também fala durante a palavra, ela fica marcada como sobreposta.
 */
export function assignSpeakers(words: readonly Word[], turns: readonly SpeakerTurn[]): SpeakerWord[] {
  if (turns.length === 0) return words.map((w) => ({ ...w, speaker: 0, overlap: false }));
  // Sem ordem temporal, percorre tudo na ordem original para preservar os desempates.
  const ordered = inTimeOrder(turns) && inTimeOrder(words);
  let first = 0;
  let previous = turns[0]!;
  return words.map((word) => {
    // Em turnos aninhados, o último a terminar pode ter começado antes dos demais.
    while (ordered && first < turns.length && turns[first]!.endMs < word.startMs) {
      const ended = turns[first++]!;
      if (ended.endMs > previous.endMs) previous = ended;
    }
    let nearest = previous;
    const bySpeaker = new Map<number, number>();
    for (let i = first; i < turns.length; i++) {
      const turn = turns[i]!;
      const ms = overlapMs(word, turn);
      if (ms > 0) bySpeaker.set(turn.speaker, (bySpeaker.get(turn.speaker) ?? 0) + ms);
      else if (gapMs(turn, word) < gapMs(nearest, word)) nearest = turn;
      // O primeiro turno depois da palavra já é o mais próximo desse lado.
      if (ordered && turn.startMs >= word.endMs) break;
    }
    if (bySpeaker.size === 0) {
      return { ...word, speaker: nearest.speaker, overlap: false };
    }
    const [speaker] = [...bySpeaker].reduce((best, entry) => (entry[1] > best[1] ? entry : best));
    return { ...word, speaker, overlap: bySpeaker.size > 1 };
  });
}

/** Um trecho de áudio colado na trilha que vai para a diarização, e onde ele estava na original. */
export interface PackedSpan {
  /** Onde o trecho começa na trilha original. */
  sourceMs: number;
  /** Onde ele começa no áudio colado. */
  packedMs: number;
  lengthMs: number;
}

/** O silêncio entre dois trechos colados, para a segmentação não grudar o fim de um no começo do outro. */
export const PACK_GAP_MS = 500;

/**
 * Só a fala do VAD vai para a diarização (ADR-0015): os trechos são colados com um silêncio curto
 * entre eles. Uma hora de reunião com metade de silêncio leva metade da memória e do tempo.
 */
export function packSpans(speech: readonly Span[], gap = PACK_GAP_MS): PackedSpan[] {
  const packed: PackedSpan[] = [];
  let at = 0;
  for (const span of [...speech].sort((a, b) => a.startMs - b.startMs)) {
    const lengthMs = span.endMs - span.startMs;
    if (lengthMs <= 0) continue;
    const last = packed[packed.length - 1];
    // Falas que se tocam ou se sobrepõem viram um trecho só.
    if (last && span.startMs <= last.sourceMs + last.lengthMs) {
      last.lengthMs = Math.max(last.lengthMs, span.endMs - last.sourceMs);
      at = last.packedMs + last.lengthMs + gap;
      continue;
    }
    packed.push({ sourceMs: span.startMs, packedMs: at, lengthMs });
    at += lengthMs + gap;
  }
  return packed;
}

/** Os turnos achados no áudio colado de volta para o relógio da trilha; um turno que passa de um trecho a outro se parte. */
export function unpackTurns(turns: readonly SpeakerTurn[], packed: readonly PackedSpan[]): SpeakerTurn[] {
  const out: SpeakerTurn[] = [];
  // packSpans gera blocos em ordem e sem sobreposição. Os turnos do
  // motor podem se sobrepor ou voltar no tempo, então buscamos cada início.
  const ordered = packed.every((span, i) => {
    const previous = packed[i - 1];
    return !previous || previous.packedMs + previous.lengthMs <= span.packedMs;
  });
  function firstOverlappingBlock(startMs: number): number {
    if (!ordered) return 0;
    let first = 0;
    let limit = packed.length;
    while (first < limit) {
      const mid = Math.floor((first + limit) / 2);
      const span = packed[mid]!;
      if (span.packedMs + span.lengthMs <= startMs) first = mid + 1;
      else limit = mid;
    }
    return first;
  }

  for (const turn of turns) {
    const first = firstOverlappingBlock(turn.startMs);
    for (let i = first; i < packed.length; i++) {
      const p = packed[i]!;
      if (ordered && p.packedMs >= turn.endMs) break;
      const startMs = Math.max(turn.startMs, p.packedMs);
      const endMs = Math.min(turn.endMs, p.packedMs + p.lengthMs);
      if (endMs <= startMs) continue;
      const shift = p.sourceMs - p.packedMs;
      out.push({ speaker: turn.speaker, startMs: startMs + shift, endMs: endMs + shift });
    }
  }
  return out.sort((a, b) => a.startMs - b.startMs);
}

/**
 * Os falantes renumerados pela ordem em que aparecem: o primeiro a falar é o 0. A diarização
 * numera os clusters como quer, e a tela mostra "Falante 1, 2, 3" na ordem da reunião.
 */
export function renumberSpeakers(diarization: Diarization): Diarization {
  const order = new Map<number, number>();
  for (const turn of [...diarization.turns].sort((a, b) => a.startMs - b.startMs))
    if (!order.has(turn.speaker)) order.set(turn.speaker, order.size);
  const centroids: Record<number, number[]> = {};
  for (const [from, to] of order) {
    const centroid = diarization.centroids[from];
    if (centroid) centroids[to] = centroid;
  }
  return { turns: diarization.turns.map((t) => ({ ...t, speaker: order.get(t.speaker)! })), centroids };
}

export function cosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! ** 2;
    nb += b[i]! ** 2;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

/** A média dos vetores, como o centroide de um cluster. */
export function meanVector(vectors: readonly (readonly number[])[]): number[] {
  const first = vectors[0];
  if (!first) return [];
  return first.map((_, i) => vectors.reduce((sum, v) => sum + (v[i] ?? 0), 0) / vectors.length);
}

/** O centroide salvo puxado na direção do novo, como se fosse a média de `count + 1` reuniões. */
export function blendCentroid(saved: readonly number[], count: number, next: readonly number[]): number[] {
  return saved.map((value, i) => (value * count + (next[i] ?? value)) / (count + 1));
}

/**
 * Limiares da similaridade cosseno para o TitaNet (ADR-0015, ADR-0028). Em 13 vozes do AMI a mesma
 * pessoa deu 0,79 a 0,95 e pessoas diferentes até 0,51. No Certas Palavras (poucos segundos de fita por pessoa)
 * o alto em 0,8 deixou 2 nomes errados em 3.456 pares, contra 8 com 0,75: na dúvida o app pergunta.
 * O conjunto de calibração dos colegas (`evals/vozes/`) ainda pode mudar os dois.
 */
export const VOICE_THRESHOLDS = { high: 0.8, doubt: 0.55 } as const;

export interface SavedVoice {
  id: string;
  name: string;
  channel: VoiceChannel;
  /** O modelo de embedding do centroide: vetores de modelos diferentes não se comparam (ADR-0028). */
  model: string;
  centroid: number[];
}

export interface VoiceMatch {
  voice: SavedVoice;
  score: number;
  /** Acima do limiar alto: o nome vem preenchido. Na faixa de dúvida, a tela pergunta. */
  sure: boolean;
}

/**
 * Cada cluster recebe a voz mais parecida, sem a mesma pessoa ir para dois clusters da trilha:
 * os pares de maior similaridade escolhem primeiro.
 */
export function matchClusters(
  clusters: readonly { id: string; channel: VoiceChannel; model: string; centroid: readonly number[] }[],
  voices: readonly SavedVoice[],
  thresholds: { high: number; doubt: number } = VOICE_THRESHOLDS,
): Map<string, VoiceMatch> {
  const pairs = clusters.flatMap((cluster) =>
    voices
      .filter((v) => v.channel === cluster.channel && v.model === cluster.model)
      .map((voice) => ({ cluster: cluster.id, voice, score: cosine(cluster.centroid, voice.centroid) }))
      .filter((p) => p.score >= thresholds.doubt),
  );
  pairs.sort((a, b) => b.score - a.score);
  const matches = new Map<string, VoiceMatch>();
  const taken = new Set<string>();
  for (const pair of pairs) {
    if (matches.has(pair.cluster) || taken.has(pair.voice.id)) continue;
    matches.set(pair.cluster, { voice: pair.voice, score: pair.score, sure: pair.score >= thresholds.high });
    taken.add(pair.voice.id);
  }
  return matches;
}

/** Só a rodada de apresentação conta: alguém citando "a Ana" no meio da reunião não é a Ana se apresentando. */
export const INTRO_WINDOW_MS = 5 * 60_000;

const NAME = "([A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõçü'-]+)";
const INTRO_PATTERNS = [
  new RegExp(`\\b(?:eu sou|eu me chamo|meu nome é|meu nome e|aqui é|aqui quem fala é|quem fala é|sou)\\s+(?:a |o )?${NAME}`, 'i'),
  new RegExp(`\\b(?:i am|i'm|my name is|this is)\\s+${NAME}`, 'i'),
];
/** Palavras que vêm depois de "sou" e não são nome: "sou eu", "sou o responsável". */
const NOT_NAMES = new Set(['eu', 'um', 'uma', 'do', 'da', 'de', 'aqui', 'here', 'the', 'from', 'going', 'not', 'sorry', 'just', 'so', 'very']);

/**
 * O nome que cada falante disse ao se apresentar ("eu sou a Ana, do financeiro") nos primeiros
 * minutos, para sugerir na tela de falantes. O primeiro nome dito por cada falante vale.
 */
export function introNames(lines: readonly { speaker: string; startMs: number; text: string }[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const line of [...lines].sort((a, b) => a.startMs - b.startMs)) {
    if (line.startMs > INTRO_WINDOW_MS) break;
    if (names.has(line.speaker)) continue;
    for (const pattern of INTRO_PATTERNS) {
      const match = pattern.exec(line.text);
      const name = match?.[1];
      // O padrão é sem diferenciar maiúsculas, mas um nome próprio começa com maiúscula.
      if (!name || NOT_NAMES.has(name.toLowerCase()) || name[0] !== name[0]!.toUpperCase()) continue;
      names.set(line.speaker, name);
      break;
    }
  }
  return names;
}

/** A chave da reunião no `vozes.sqlite`: a pasta do projeto, sem diferença de caixa ou de barra, e o id. */
export function meetingKey(projectDir: string, meetingId: string): string {
  return `${projectDir.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()}#${meetingId}`;
}

/** A forma do nome que identifica a pessoa: "ana", "Ana " e "ÁNA" são a mesma. */
export function nameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function sameName(a: string, b: string): boolean {
  return nameKey(a) === nameKey(b);
}
