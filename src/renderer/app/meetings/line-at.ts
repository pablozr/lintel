import type { TranscriptLine } from '../../../shared/contracts';

/**
 * A fala de um trecho citado: a que começa naquele segundo; senão, a que contém o tempo ou a última
 * que começou antes dele. A citação só guarda segundos inteiros: "01:28" é a fala que começa em
 * 88,4 s, e não a anterior, que ainda tocava em 88,0 s.
 *
 * A busca passa também o texto: duas vozes numa legenda VTT começam no mesmo instante. Sem a fala com
 * aquele começo e aquele texto, a transcrição mudou e nenhuma é marcada.
 */
export function lineAt(lines: readonly (Pick<TranscriptLine, 'start' | 'end'> & { text?: string })[], at: number, text: string | null = null): number | null {
  if (text !== null) {
    const found = lines.findIndex((line) => line.start === at && line.text?.trim() === text);
    return found === -1 ? null : found;
  }
  // Um começo exato ganha: duas pessoas podem começar dentro do mesmo segundo.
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
