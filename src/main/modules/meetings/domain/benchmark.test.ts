import { describe, expect, it } from 'vitest';
import { benchmarkSample, chooseModel, realTimeFactor } from './benchmark';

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

  it('fica sempre com o Parakeet e liga o ao vivo só numa máquina folgada', () => {
    expect(chooseModel({ small: 0.24 }, now)).toEqual({ model: 'parakeet', live: false, rtf: { small: 0.24 }, measuredAt: now });
    expect(chooseModel({ small: 0.1 }, now)).toMatchObject({ model: 'parakeet', live: true });
    expect(chooseModel({}, now).live).toBe(false);
  });
});
