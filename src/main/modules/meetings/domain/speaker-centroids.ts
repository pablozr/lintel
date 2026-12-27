import type { VoicedTurn } from './refine-speakers';
import { meanVector } from './speakers';

/** Por falante, os turnos mais longos bastam para o centroide; uma hora de reunião tem centenas. */
const TURNS_PER_CENTROID = 30;
/** Um turno curto demais dá um embedding ruim. */
const MIN_TURN_MS = 1_000;

/** A média dos embeddings normalizados dos turnos mais longos de cada falante. */
export function speakerCentroids(turns: readonly VoicedTurn[]): Record<number, number[]> {
  const bySpeaker = new Map<number, VoicedTurn[]>();
  for (const turn of turns) {
    const group = bySpeaker.get(turn.speaker);
    if (group) group.push(turn);
    else bySpeaker.set(turn.speaker, [turn]);
  }
  const out: Record<number, number[]> = {};
  for (const [speaker, list] of bySpeaker) {
    const longest = list.sort((a, b) => b.endMs - b.startMs - (a.endMs - a.startMs)).slice(0, TURNS_PER_CENTROID);
    const usable = longest.filter((t) => t.endMs - t.startMs >= MIN_TURN_MS);
    const embeddings = (usable.length ? usable : longest.slice(0, 1)).flatMap((turn) => (turn.voice ? [turn.voice] : []));
    if (embeddings.length) out[speaker] = meanVector(embeddings);
  }
  return out;
}
