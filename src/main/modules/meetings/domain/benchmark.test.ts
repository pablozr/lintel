import { describe, expect, it } from 'vitest';
import { benchmarkSample, chooseModel, nextToMeasure, realTimeFactor } from './benchmark';

const now = '2026-12-17T21:00:00.000Z';

describe('benchmark do Whisper', () => {
  it('mede 30 s da janela com mais fala, e não mede com pouca fala', () => {
    const windows = [
      { track: 'mic' as const, startMs: 0, endMs: 12_000 },
      { track: 'sistema' as const, startMs: 5_000, endMs: 95_000 },
    ];
    expect(benchmarkSample(windows)).toEqual({ track: 'sistema', startMs: 5_000, endMs: 35_000 });
    expect(benchmarkSample([{ track: 'mic', startMs: 0, endMs: 20_000 }])).toEqual({ track: 'mic', startMs: 0, endMs: 20_000 });
    expect(benchmarkSample([{ track: 'mic', startMs: 0, endMs: 14_000 }])).toBeNull();
    expect(benchmarkSample([])).toBeNull();
  });

  it('conta o fator sobre o bloco de 30 s do Whisper', () => {
    expect(realTimeFactor(7_236)).toBe(0.241);
    expect(realTimeFactor(30_000)).toBe(1);
  });

  it('mede o turbo quando o small indica que ele cabe, e o medium quando o turbo quase coube', () => {
    expect(nextToMeasure({})).toBeNull();
    expect(nextToMeasure({ small: 0.24 })).toBe('turbo');
    expect(nextToMeasure({ small: 0.5 })).toBe('turbo');
    expect(nextToMeasure({ small: 0.6 })).toBeNull();
    expect(nextToMeasure({ small: 0.24, turbo: 0.7 })).toBeNull();
    expect(nextToMeasure({ small: 0.4, turbo: 1.3 })).toBe('medium');
    expect(nextToMeasure({ small: 0.45, turbo: 1.6 })).toBeNull();
    expect(nextToMeasure({ small: 0.4, turbo: 1.3, medium: 0.9 })).toBeNull();
  });

  it('escolhe o melhor modelo que cabe no tempo e liga o ao vivo só numa máquina folgada', () => {
    expect(chooseModel({ small: 0.24, turbo: 0.7 }, now)).toEqual({ model: 'turbo', live: false, rtf: { small: 0.24, turbo: 0.7 }, measuredAt: now });
    expect(chooseModel({ small: 0.1, turbo: 0.3 }, now)).toMatchObject({ model: 'turbo', live: true });
    expect(chooseModel({ small: 0.4, turbo: 1.3 }, now).model).toBe('small');
    expect(chooseModel({ small: 0.4, turbo: 1.3, medium: 0.9 }, now).model).toBe('medium');
    // Nem o small cabe: vai ele mesmo, que é o mais leve.
    expect(chooseModel({ small: 1.4 }, now).model).toBe('small');
  });
});
