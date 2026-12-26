import { describe, expect, it } from 'vitest';
import { draftCut } from './live-draft';
import { joinWords } from './span';

/** `seconds` de níveis de 10 ms, com fala a -20 dB e pausas de 100 ms a -60 dB começando nos quadros de `pauses`. */
function levels(seconds: number, pauses: number[] = []): number[] {
  return Array.from({ length: seconds * 100 }, (_, f) => (pauses.some((p) => f >= p && f < p + 10) ? -60 : -20));
}

describe('rascunho ao vivo', () => {
  it('espera 5 s e corta na pausa, sem partir a fala', () => {
    expect(draftCut(levels(4, [200]))).toBeNull();
    expect(draftCut(levels(7, [200, 650]))).toBe(6_500);
  });

  it('sem pausa, espera até 10 s e corta no ponto mais baixo', () => {
    expect(draftCut(levels(8))).toBeNull();
    const busy = levels(12);
    busy[870] = -30;
    expect(draftCut(busy)).toBe(8_700);
  });

  it('junta as palavras do Whisper num texto só', () => {
    const word = (text: string) => ({ startMs: 0, endMs: 0, text });
    expect(joinWords([word(' O'), word(' prazo'), word(' é'), word(' março.')])).toBe('O prazo é março.');
    expect(joinWords([])).toBe('');
  });
});
