import { FRAME_MS, SILENCE_DB } from './echo';
import type { Word } from './transcript';

/** O modelo do rascunho ao vivo (ADR-0009): o mais leve, o único que o benchmark mede para isso. */
export const LIVE_MODEL = 'small';
/** Pedaços de 5 a 10 s: menos que isso o Whisper erra por falta de contexto, mais atrasa o rascunho. */
export const DRAFT_MIN_MS = 5_000;
export const DRAFT_MAX_MS = 10_000;
/** Se a máquina ficou para trás mais que isso, o rascunho pula para o presente e perde o meio. */
export const DRAFT_BEHIND_MS = 30_000;

/**
 * Onde cortar o próximo pedaço, em ms desde o começo dele, pelos níveis de 10 ms das trilhas
 * somadas. Corta na pausa mais quieta entre 5 e 10 s, para não partir uma palavra; sem pausa,
 * corta aos 10 s no ponto mais baixo. Null: ainda não dá para cortar.
 */
export function draftCut(levels: ArrayLike<number>): number | null {
  const min = DRAFT_MIN_MS / FRAME_MS;
  const max = DRAFT_MAX_MS / FRAME_MS;
  const end = Math.min(levels.length, max);
  if (end <= min) return null;
  let quietest = min;
  for (let f = min + 1; f < end; f++) if (levels[f]! < levels[quietest]!) quietest = f;
  if (levels[quietest]! > SILENCE_DB && levels.length < max) return null;
  return quietest * FRAME_MS;
}

/** O texto de um pedaço, das palavras do Whisper. Vazio quando ele não ouviu fala. */
export function draftText(words: readonly Word[]): string {
  return words
    .map((w) => w.text)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}
