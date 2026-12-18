import { describe, expect, it } from 'vitest';
import { byteRange, MAX_RANGE_BYTES, mixTracks, sampleSpan, wavSlice } from './playback';
import { wavHeader } from './wav';

describe('pedaço pedido pelo player', () => {
  it('lê o cabeçalho Range e limita a resposta', () => {
    expect(byteRange(null, 1_000)).toEqual({ start: 0, end: 999 });
    expect(byteRange('bytes=100-199', 1_000)).toEqual({ start: 100, end: 199 });
    expect(byteRange('bytes=900-', 1_000)).toEqual({ start: 900, end: 999 });
    expect(byteRange('bytes=-100', 1_000)).toEqual({ start: 900, end: 999 });
    expect(byteRange('bytes=900-5000', 1_000)).toEqual({ start: 900, end: 999 });
    expect(byteRange('bytes=0-', 10 * MAX_RANGE_BYTES)).toEqual({ start: 0, end: MAX_RANGE_BYTES - 1 });
    expect(byteRange('bytes=1000-', 1_000)).toBeNull();
    expect(byteRange('bytes=-', 1_000)).toBeNull();
    expect(byteRange('itens=0-1', 1_000)).toBeNull();
  });

  it('acha as amostras de um pedaço que começa no meio de uma', () => {
    expect(sampleSpan({ start: 0, end: 43 })).toEqual({ from: 0, count: 0 });
    expect(sampleSpan({ start: 0, end: 47 })).toEqual({ from: 0, count: 2 });
    expect(sampleSpan({ start: 47, end: 50 })).toEqual({ from: 1, count: 3 });
  });
});

describe('mistura das trilhas', () => {
  it('soma, completa a mais curta com silêncio e satura', () => {
    const mixed = mixTracks([Int16Array.from([1, 30_000, -30_000]), Int16Array.from([2, 10_000])], 3);
    expect([...mixed]).toEqual([3, 32_767, -30_000]);
  });

  it('monta os bytes do WAV com o cabeçalho e o áudio no lugar certo', () => {
    const pcm = Int16Array.from([0x0201, 0x0403, 0x0605]);
    const whole = wavSlice({ start: 0, end: 49 }, 6, pcm, 0);
    expect([...whole.subarray(0, 44)]).toEqual([...wavHeader(6)]);
    expect([...whole.subarray(44)]).toEqual([1, 2, 3, 4, 5, 6]);
    // Começa na segunda metade da primeira amostra: `pcm` vem a partir da amostra 0.
    expect([...wavSlice({ start: 45, end: 47 }, 6, pcm, 0)]).toEqual([2, 3, 4]);
    expect([...wavSlice({ start: 46, end: 49 }, 6, pcm.subarray(1), 1)]).toEqual([3, 4, 5, 6]);
    expect([...wavSlice({ start: 40, end: 45 }, 6, pcm, 0)]).toEqual([6, 0, 0, 0, 1, 2]);
  });
});
