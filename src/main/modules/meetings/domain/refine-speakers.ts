// A segunda passada da diarização (ADR-0029). O clustering decide com pedaços curtos de voz e erra
// de dois jeitos: manda uma fala inteira para a outra pessoa e junta duas vozes parecidas num grupo
// só. Aqui cada turno já tem o embedding da fala inteira, que é bem mais estável.
import type { Span } from './span';
import { cosine, type SpeakerTurn } from './speakers';

export interface VoicedTurn extends SpeakerTurn {
  /** O embedding normalizado do turno; null quando ele é curto demais para o modelo. */
  voice: number[] | null;
}

type Voiced = VoicedTurn & { voice: number[] };

/**
 * O TitaNet aceita no máximo 122,88 s de uma vez (12.288 quadros de 10 ms). Acima disso o addon não
 * devolve erro: ele derruba o processo da diarização, e a reunião fica sem falantes.
 */
const MAX_VOICE_MS = 120_000;

/** O pedaço do turno que vai para o embedding: o turno inteiro, ou o começo dele num monólogo. */
export function voiceSpan({ startMs, endMs }: Span): Span {
  return { startMs, endMs: Math.min(endMs, startMs + MAX_VOICE_MS) };
}

/** Só turnos deste tamanho para cima desenham a voz de um falante. */
const MODEL_TURN_MS = 1_500;
/** Quanto a outra voz precisa ser mais parecida para o turno mudar de dono. */
const MOVE_MARGIN = 0.1;
/** Duas metades de um grupo com similaridade abaixo disto são duas pessoas. */
const SPLIT_BELOW = 0.6;
/** Cada metade precisa de fala bastante: uma risada ou um ruído também soa como outra voz. */
const SPLIT_MIN_MS = 15_000;
const SPLIT_MIN_TURNS = 2;
const MAX_ROUNDS = 20;

const length = (t: SpeakerTurn) => t.endMs - t.startMs;
const total = (turns: readonly SpeakerTurn[]) => turns.reduce((sum, t) => sum + length(t), 0);
const isModel = (t: VoicedTurn): t is Voiced => t.voice !== null && length(t) >= MODEL_TURN_MS;

/** A voz média, em que cada turno pesa pelo tempo de fala. */
function voiceOf(turns: readonly Voiced[]): number[] {
  const sum = new Array<number>(turns[0]!.voice.length).fill(0);
  for (const turn of turns) {
    const weight = length(turn);
    for (let i = 0; i < sum.length; i++) sum[i] = sum[i]! + (turn.voice[i] ?? 0) * weight;
  }
  return sum.map((value) => value / turns.length);
}

function voices(turns: readonly VoicedTurn[]): Map<number, number[]> {
  const bySpeaker = new Map<number, Voiced[]>();
  for (const turn of turns) {
    if (!isModel(turn)) continue;
    const group = bySpeaker.get(turn.speaker);
    if (group) group.push(turn);
    else bySpeaker.set(turn.speaker, [turn]);
  }
  return new Map([...bySpeaker].map(([speaker, list]) => [speaker, voiceOf(list)]));
}

/** Cada turno vai para a voz mais parecida, salvo se essa pessoa já fala por cima dele. */
function reassign(turns: readonly VoicedTurn[]): VoicedTurn[] {
  const known = voices(turns);
  return turns.map((turn) => {
    const own = known.get(turn.speaker);
    if (!turn.voice || !own) return turn;
    let best = { speaker: turn.speaker, score: cosine(turn.voice, own) + MOVE_MARGIN };
    for (const [speaker, voice] of known) {
      if (speaker === turn.speaker) continue;
      const score = cosine(turn.voice, voice);
      if (score <= best.score) continue;
      if (turns.some((o) => o.speaker === speaker && o.startMs < turn.endMs && o.endMs > turn.startMs)) continue;
      best = { speaker, score };
    }
    return best.speaker === turn.speaker ? turn : { ...turn, speaker: best.speaker };
  });
}

/** O grupo em duas metades (2-means), a partir dos dois turnos menos parecidos. */
function halves(turns: readonly Voiced[]): { a: Voiced[]; b: Voiced[]; similarity: number } | null {
  let seed: { score: number; a: number[]; b: number[] } | null = null;
  // Os mais longos bastam para achar as sementes, e o custo não cresce com o quadrado da reunião.
  const longest = [...turns].sort((x, y) => length(y) - length(x)).slice(0, 100);
  for (const [i, x] of longest.entries())
    for (const y of longest.slice(i + 1)) {
      const score = cosine(x.voice, y.voice);
      if (!seed || score < seed.score) seed = { score, a: x.voice, b: y.voice };
    }
  if (!seed) return null;
  let { a: voiceA, b: voiceB } = seed;
  let a: Voiced[] = [];
  let b: Voiced[] = [];
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const nextA: Voiced[] = [];
    const nextB: Voiced[] = [];
    for (const turn of turns) {
      const group = cosine(turn.voice, voiceA) >= cosine(turn.voice, voiceB) ? nextA : nextB;
      group.push(turn);
    }
    if (!nextA.length || !nextB.length) return null;
    const stable = nextA.length === a.length && nextA.every((t, i) => t === a[i]);
    if (stable) break;
    a = nextA;
    b = nextB;
    voiceA = voiceOf(a);
    voiceB = voiceOf(b);
  }
  return { a, b, similarity: cosine(voiceA, voiceB) };
}

/** Parte em dois o primeiro grupo com duas vozes, ou devolve null se não houver nenhum. */
function splitOne(turns: readonly VoicedTurn[]): VoicedTurn[] | null {
  const speakers = [...new Set(turns.map((t) => t.speaker))];
  const models = turns.filter(isModel);
  for (const speaker of speakers) {
    const group = models.filter((t) => t.speaker === speaker);
    if (group.length < 2 * SPLIT_MIN_TURNS || total(group) < 2 * SPLIT_MIN_MS) continue;
    const found = halves(group);
    if (!found || found.similarity >= SPLIT_BELOW) continue;
    if ([found.a, found.b].some((half) => half.length < SPLIT_MIN_TURNS || total(half) < SPLIT_MIN_MS)) continue;
    const [voiceA, voiceB] = [voiceOf(found.a), voiceOf(found.b)];
    const fresh = Math.max(...speakers) + 1;
    return turns.map((t) => (t.speaker === speaker && t.voice && cosine(t.voice, voiceB) > cosine(t.voice, voiceA) ? { ...t, speaker: fresh } : t));
  }
  return null;
}

/**
 * Corrige o dono dos turnos e separa os grupos com duas vozes. `fixedCount`: o número de pessoas foi
 * informado, então nenhum grupo novo aparece.
 */
export function refineSpeakers(turns: readonly VoicedTurn[], fixedCount: boolean): VoicedTurn[] {
  let refined = reassign(turns);
  if (fixedCount) return refined;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const split = splitOne(refined);
    if (!split) break;
    refined = reassign(split);
  }
  return refined;
}
