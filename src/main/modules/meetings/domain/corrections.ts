import type { Track } from '../../../../shared/contracts';
import { joinWords, type Span, type Word } from './span';
import { isDiarizedSpeaker, type Speaker, type Transcript, type TranscriptSegment } from './transcript';

/**
 * As correções da pessoa, à parte do que o modelo escreveu (ADR-0034). O `transcricao.json` já vem com
 * elas aplicadas, porque é ele que os agentes leem; aqui fica o original, para desfazer, e a correção,
 * para voltar ao lugar quando a reunião é transcrita de novo.
 */
export interface Correction extends Span {
  track: Track;
  original: { text: string; speaker: Speaker };
  /** Null: o texto é o do modelo. */
  text: string | null;
  /** Null: o falante é o da diarização. */
  speaker: Speaker | null;
}

export const correctionsFile = 'correcoes.json';

export function correctionsJson(corrections: readonly Correction[]): string {
  const data = {
    versao: 1,
    correcoes: [...corrections]
      .sort((a, b) => a.startMs - b.startMs)
      .map((c) => ({
        trilha: c.track,
        inicioMs: c.startMs,
        fimMs: c.endMs,
        textoOriginal: c.original.text,
        falanteOriginal: c.original.speaker,
        texto: c.text,
        falante: c.speaker,
      })),
  };
  return `${JSON.stringify(data, null, 2)}\n`;
}

/** Null se o arquivo está estragado: quem lê não pode gravar por cima e perder o que há nele. */
export function readCorrections(json: string | null): Correction[] | null {
  if (json === null) return [];
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  const list = (data as { correcoes?: unknown } | null)?.correcoes;
  if (!Array.isArray(list)) return null;
  const corrections: Correction[] = [];
  for (const item of list as unknown[]) {
    const { trilha, inicioMs, fimMs, textoOriginal, falanteOriginal, texto, falante } = (item ?? {}) as Record<string, unknown>;
    if (trilha !== 'mic' && trilha !== 'sistema') return null;
    if (typeof inicioMs !== 'number' || typeof fimMs !== 'number') return null;
    if (typeof textoOriginal !== 'string' || typeof falanteOriginal !== 'string') return null;
    corrections.push({
      track: trilha,
      startMs: inicioMs,
      endMs: fimMs,
      original: { text: textoOriginal, speaker: falanteOriginal },
      text: typeof texto === 'string' ? texto : null,
      speaker: typeof falante === 'string' ? falante : null,
    });
  }
  return corrections;
}

export function correctionOf(corrections: readonly Correction[], segment: TranscriptSegment): Correction | null {
  return corrections.find((c) => c.track === segment.track && c.startMs === segment.startMs && c.endMs === segment.endMs) ?? null;
}

/**
 * As correções como a transcrição as mostra. Se uma gravação caiu entre os dois arquivos, vale a
 * transcrição, e o original fica. A correção sem fala do mesmo tempo passa como está.
 */
export function settleCorrections(corrections: readonly Correction[], segments: readonly TranscriptSegment[]): Correction[] {
  const key = (s: Span & { track: Track }) => `${s.track} ${s.startMs} ${s.endMs}`;
  const byTime = new Map(segments.map((s) => [key(s), s]));
  return corrections.flatMap((c) => {
    const segment = byTime.get(key(c));
    if (!segment || (segment.text === (c.text ?? c.original.text) && segment.speaker === (c.speaker ?? c.original.speaker))) return [c];
    const text = segment.text === c.original.text ? null : segment.text;
    const speaker = segment.speaker === c.original.speaker ? null : segment.speaker;
    return text === null && speaker === null ? [] : [{ ...c, text, speaker }];
  });
}

/** Corrige uma fala. Voltar ao texto e ao falante do original apaga a correção. */
export function correctSegment(
  corrections: readonly Correction[],
  segment: TranscriptSegment,
  change: { text: string; speaker: Speaker },
): { segment: TranscriptSegment; corrections: Correction[] } {
  const previous = correctionOf(corrections, segment);
  const original = previous?.original ?? { text: segment.text, speaker: segment.speaker };
  const others = corrections.filter((c) => c !== previous);
  const text = change.text === original.text ? null : change.text;
  const speaker = change.speaker === original.speaker ? null : change.speaker;
  const { track, startMs, endMs } = segment;
  return {
    segment: { ...segment, text: change.text, speaker: change.speaker, words: alignWords(segment.words, change.text) },
    corrections: text === null && speaker === null ? others : [...others, { track, startMs, endMs, original, text, speaker }],
  };
}

/**
 * Põe as correções numa transcrição nova da mesma reunião. As falas podem ter sido cortadas em outros
 * pontos, então o que vale é o tempo: as palavras novas dentro do trecho corrigido saem, e a fala
 * corrigida entra com o começo e o fim de antes, para a citação `[mm:ss]` continuar certa.
 * `lostSpeakers`: trocas de falante sem ninguém correspondente na separação nova.
 */
export function reapplyCorrections(
  fresh: Transcript,
  corrections: readonly Correction[],
  previous: Transcript | null,
): { transcript: Transcript; corrections: Correction[]; lostSpeakers: number } {
  if (corrections.length === 0) return { transcript: fresh, corrections: [], lostSpeakers: 0 };
  const lookup = new CorrectionLookup(corrections);
  const taken = corrections.map(() => [] as { word: Word; segment: TranscriptSegment }[]);
  const segments: TranscriptSegment[] = [];
  for (const segment of fresh.segments) {
    const same = lookup.exact(segment);
    const owners = segment.words.map((word) => (same !== -1 ? same : lookup.owner(segment.track, word)));
    owners.forEach((owner, i) => taken[owner]?.push({ word: segment.words[i]!, segment }));
    if (owners.every((owner) => owner === -1)) segments.push(segment);
    else segments.push(...leftovers(segment, owners));
  }

  const present = new Set(fresh.segments.map((s) => s.speaker));
  const matches = matchSpeakers(previous, lookup, fresh);
  const matched = (id: Speaker) => matches.get(id) ?? (present.has(id) && (!previous || !isDiarizedSpeaker(id)) ? id : null);

  let lostSpeakers = 0;
  const kept: Correction[] = [];
  corrections.forEach((correction, i) => {
    const words = taken[i]!;
    const original = words.length
      ? { text: joinWords(words.map((w) => w.word)), speaker: longestSpeaker(words) }
      : { ...correction.original, speaker: matched(correction.original.speaker) ?? correction.original.speaker };
    const speaker = correction.speaker === null ? null : matched(correction.speaker);
    if (correction.speaker !== null && speaker === null) lostSpeakers++;
    const text = correction.text ?? original.text;
    if (correction.text !== null || speaker !== null) kept.push({ ...correction, original, speaker });
    const segment: TranscriptSegment = {
      startMs: correction.startMs,
      endMs: correction.endMs,
      speaker: speaker ?? original.speaker,
      track: correction.track,
      text,
      words: alignWords(words.length ? words.map((w) => w.word) : [{ startMs: correction.startMs, endMs: correction.endMs, text }], text),
    };
    if (words.some((w) => w.segment.overlap)) segment.overlap = true;
    segments.push(segment);
  });
  return { transcript: { ...fresh, segments: segments.sort((a, b) => a.startMs - b.startMs) }, corrections: kept, lostSpeakers };
}

interface Interval {
  index: number;
  start: number;
  latestEnd: number;
}

/** As posições apontam para a lista original, inclusive quando duas correções coincidem. */
class CorrectionLookup {
  private readonly byStart = new Map<number, number[]>();
  private readonly tracks: Record<Track, Interval[]> = { mic: [], sistema: [] };
  private ordered = true;

  constructor(private readonly corrections: readonly Correction[]) {
    corrections.forEach((correction, index) => {
      const sameStart = this.byStart.get(correction.startMs);
      if (sameStart) sameStart.push(index);
      else this.byStart.set(correction.startMs, [index]);
      const intervals = this.tracks[correction.track];
      const last = intervals.at(-1);
      if (last && last.start > correction.startMs) this.ordered = false;
      const latestEnd = Math.max(last?.latestEnd ?? -Infinity, correction.endMs);
      intervals.push({ index, start: correction.startMs, latestEnd });
    });
  }

  exact(segment: TranscriptSegment): number {
    const candidates = this.byStart.get(segment.startMs);
    if (!candidates) return -1;
    for (const index of candidates) {
      const correction = this.corrections[index]!;
      if (correction.track === segment.track && correction.endMs === segment.endMs) return index;
    }
    return -1;
  }

  originalSpeaker(segment: TranscriptSegment): Speaker {
    return this.corrections[this.exact(segment)]?.original.speaker ?? segment.speaker;
  }

  owner(track: Track, word: Word): number {
    const middle = (word.startMs + word.endMs) / 2;
    // Arquivos editados fora do app podem estar fora de ordem. Vale a primeira ocorrência.
    if (!this.ordered) return this.corrections.findIndex((c) => c.track === track && middle >= c.startMs && middle < c.endMs);
    const intervals = this.tracks[track];
    // O maior fim até cada posição nunca diminui, mesmo com falas sobrepostas.
    // O primeiro que passa do meio da palavra é a primeira correção possível.
    let low = 0;
    let high = intervals.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (intervals[mid]!.latestEnd <= middle) low = mid + 1;
      else high = mid;
    }
    const interval = intervals[low];
    return interval && interval.start <= middle ? interval.index : -1;
  }
}

/** O que sobrou de uma fala nova, antes e depois do trecho corrigido. */
function leftovers(segment: TranscriptSegment, owners: readonly number[]): TranscriptSegment[] {
  const pieces: Word[][] = [];
  segment.words.forEach((word, i) => {
    if (owners[i] !== -1) return;
    if (i > 0 && owners[i - 1] === -1) pieces.at(-1)!.push(word);
    else pieces.push([word]);
  });
  return pieces.map((words) => ({ ...segment, startMs: words[0]!.startMs, endMs: words.at(-1)!.endMs, text: joinWords(words), words }));
}

function longestSpeaker(words: readonly { word: Word; segment: TranscriptSegment }[]): Speaker {
  const time = new Map<Speaker, number>();
  for (const { word, segment } of words) time.set(segment.speaker, (time.get(segment.speaker) ?? 0) + word.endMs - word.startMs);
  return longest(time);
}

/**
 * Os nomes dados na transcrição anterior, para a mesma pessoa na nova. O nome só passa se os dois lados
 * se escolhem: com duas pessoas juntadas em uma, vale quem falou mais, e na dúvida a tela pergunta.
 */
export function carryNames(fresh: Transcript, corrections: readonly Correction[], previous: Transcript | null): Record<Speaker, string> {
  const named = Object.entries(previous?.names ?? {});
  if (!named.length) return {};
  const shared = sharedTime(previous, new CorrectionLookup(corrections), fresh);
  const names: Record<Speaker, string> = {};
  for (const [id, name] of named) {
    const votes = shared.get(id);
    if (!votes) continue;
    const speaker = longest(votes);
    const time = votes.get(speaker)!;
    const best = [...shared].every(([other, theirs]) => other === id || (theirs.get(speaker) ?? 0) < time);
    if (best && isDiarizedSpeaker(speaker)) names[speaker] = name;
  }
  return names;
}

/** A separação de falantes numera de novo a cada vez. A mesma pessoa é quem fala nos mesmos tempos. */
function matchSpeakers(previous: Transcript | null, lookup: CorrectionLookup, fresh: Transcript): Map<Speaker, Speaker> {
  return new Map([...sharedTime(previous, lookup, fresh)].map(([id, votes]) => [id, longest(votes)]));
}

const longest = (time: ReadonlyMap<Speaker, number>): Speaker => [...time].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];

function orderedByStart(segments: readonly TranscriptSegment[]): boolean {
  return segments.every((segment, i) => i === 0 || segments[i - 1]!.startMs <= segment.startMs);
}

/** Por falante da transcrição anterior, quanto tempo ele divide com cada falante da nova. */
function sharedTime(previous: Transcript | null, lookup: CorrectionLookup, fresh: Transcript): Map<Speaker, Map<Speaker, number>> {
  const shared = new Map<Speaker, Map<Speaker, number>>();
  if (!previous) return shared;
  // As falas saem em ordem de início. Se um arquivo veio fora de ordem, percorremos
  // tudo sem reordenar: em caso de empate vale o primeiro falante encontrado.
  const ordered = orderedByStart(previous.segments) && orderedByStart(fresh.segments);
  let first = 0;
  for (const old of previous.segments) {
    const id = lookup.originalSpeaker(old);
    // Uma fala longa pode cobrir várias curtas. Só descartamos o prefixo que já terminou.
    while (ordered && first < fresh.segments.length && fresh.segments[first]!.endMs <= old.startMs) first++;
    for (let i = first; i < fresh.segments.length; i++) {
      const segment = fresh.segments[i]!;
      if (ordered && segment.startMs >= old.endMs) break;
      const ms = Math.min(old.endMs, segment.endMs) - Math.max(old.startMs, segment.startMs);
      if (segment.track !== old.track || ms <= 0) continue;
      const votes = shared.get(id) ?? new Map<Speaker, number>();
      votes.set(segment.speaker, (votes.get(segment.speaker) ?? 0) + ms);
      shared.set(id, votes);
    }
  }
  return shared;
}

/**
 * Dá tempo às palavras do texto corrigido: as que não mudaram ficam com o delas, e as trocadas dividem
 * o tempo das que saíram. Sem isso, a tela acenderia as palavras erradas enquanto toca.
 */
export function alignWords(words: readonly Word[], text: string): Word[] {
  const next = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const old = words.map((w) => w.text.trim());
  // common[i][j]: quantas palavras `old` a partir de i e `next` a partir de j têm em comum, na ordem.
  const common = Array.from({ length: old.length + 1 }, () => new Array<number>(next.length + 1).fill(0));
  for (let i = old.length - 1; i >= 0; i--)
    for (let j = next.length - 1; j >= 0; j--)
      common[i]![j] = old[i] === next[j] ? common[i + 1]![j + 1]! + 1 : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);

  const result: Word[] = [];
  let removed: Word[] = [];
  let added: string[] = [];
  const flush = () => {
    const at = result.at(-1)?.endMs ?? words[0]!.startMs;
    const startMs = removed[0]?.startMs ?? at;
    const step = ((removed.at(-1)?.endMs ?? startMs) - startMs) / (added.length || 1);
    added.forEach((word, k) =>
      result.push({ startMs: Math.round(startMs + k * step), endMs: Math.round(startMs + (k + 1) * step), text: ` ${word}` }),
    );
    removed = [];
    added = [];
  };
  let i = 0;
  let j = 0;
  while (i < old.length || j < next.length) {
    if (i < old.length && j < next.length && old[i] === next[j]) {
      flush();
      result.push({ ...words[i]!, text: ` ${next[j]}` });
      i++;
      j++;
    } else if (j >= next.length || (i < old.length && common[i + 1]![j]! >= common[i]![j + 1]!)) removed.push(words[i++]!);
    else added.push(next[j++]!);
  }
  flush();
  return result;
}
