import type { TranscriptLine } from '../../../shared/contracts';

/**
 * A fala de um trecho citado: a que começa naquele segundo; senão, a que contém o tempo ou a última
 * que começou antes dele. A citação só guarda segundos inteiros: "01:28" é a fala que começa em
 * 88,4 s, e não a anterior, que ainda tocava em 88,0 s.
 */
export function lineAt(lines: readonly Pick<TranscriptLine, 'start' | 'end'>[], at: number): number | null {
  // A busca passa o começo exato: duas pessoas podem começar dentro do mesmo segundo.
  const exact = lines.findIndex((line) => line.start === at);
  if (exact !== -1) return exact;
  const starting = lines.findIndex((line) => Math.floor(line.start) === Math.floor(at));
  if (starting !== -1) return starting;
  let best: number | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (at >= line.start && at < line.end) return i;
    if (line.start <= at && (best === null || line.start > lines[best]!.start)) best = i;
  }
  return best ?? (lines.length ? 0 : null);
}
