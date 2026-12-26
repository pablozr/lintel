import { describe, expect, it } from 'vitest';
import { addPeaks, byteRange, DUCK_GAIN, duckGains, mixTracks, sampleSpan, splitRange, wavSlice, waveformHeights } from './playback';
import { wavHeader } from './wav';

describe('pedaço pedido pelo player', () => {
  it('lê o cabeçalho Range e limita a resposta', () => {
    expect(byteRange(null, 1_000)).toEqual({ start: 0, end: 999 });
    expect(byteRange('bytes=100-199', 1_000)).toEqual({ start: 100, end: 199 });
    expect(byteRange('bytes=900-', 1_000)).toEqual({ start: 900, end: 999 });
    expect(byteRange('bytes=-100', 1_000)).toEqual({ start: 900, end: 999 });
    expect(byteRange('bytes=900-5000', 1_000)).toEqual({ start: 900, end: 999 });
    // Sem fim, vai até o último byte: o Chromium toma o tamanho da resposta como o do arquivo.
    expect(byteRange('bytes=0-', 10_000_000)).toEqual({ start: 0, end: 9_999_999 });
    expect(byteRange('bytes=1000-', 1_000)).toBeNull();
    expect(byteRange('bytes=-', 1_000)).toBeNull();
    expect(byteRange('itens=0-1', 1_000)).toBeNull();
    expect([...splitRange({ start: 5, end: 14 }, 4)]).toEqual([{ start: 5, end: 8 }, { start: 9, end: 12 }, { start: 13, end: 14 }]);
  });

  it('acha as amostras de um pedaço que começa no meio de uma', () => {
    expect(sampleSpan({ start: 0, end: 43 })).toEqual({ from: 0, count: 0 });
    expect(sampleSpan({ start: 0, end: 47 })).toEqual({ from: 0, count: 2 });
    expect(sampleSpan({ start: 47, end: 50 })).toEqual({ from: 1, count: 3 });
  });
});

describe('mistura das trilhas', () => {
  it('soma, completa a mais curta com silêncio e satura', () => {
    // Menos de um quadro de 10 ms: sem nível medido, sem ducking.
    const mixed = mixTracks([Int16Array.from([1, 30_000, -30_000]), Int16Array.from([2, 10_000])], 3);
    expect([...mixed]).toEqual([3, 32_767, -30_000]);
  });

  it('abaixa a trilha calada enquanto só a outra fala, com rampa', () => {
    const talk = (from: number, to: number, frames = 300) => Float32Array.from({ length: frames }, (_, f) => (f >= from && f < to ? -20 : -70));
    // O microfone fala até 1 s; a chamada fala de 2 s em diante.
    const [mic, sys] = duckGains([talk(0, 100), talk(200, 300)]);
    expect(mic![50]).toBe(1);
    expect(sys![50]).toBeCloseTo(DUCK_GAIN);
    expect(mic![250]).toBeCloseTo(DUCK_GAIN);
    expect(sys![250]).toBe(1);
    // No silêncio entre as falas, depois da folga de 200 ms, ninguém abaixa.
    expect(mic![150]).toBe(1);
    expect(sys![150]).toBe(1);
    // A queda é uma rampa: no meio dela o ganho está entre os dois.
    const ramp = [...sys!.slice(100, 140)];
    expect(ramp.some((g) => g > DUCK_GAIN + 0.05 && g < 0.95)).toBe(true);
    // Falando junto, ninguém abaixa.
    const [a, b] = duckGains([talk(0, 300), talk(0, 300)]);
    expect(Math.min(...a!, ...b!)).toBe(1);
  });

  it('os picos por bloco coincidem com os de cada amostra, até com mais barras que amostras', () => {
    for (const total of [1, 17, 119, 120, 121, 997, 48_001]) {
      const expected = new Float32Array(120);
      const peaks = new Float32Array(120);
      for (const seed of [0, 31]) {
        const pcm = Int16Array.from({ length: total }, (_, i) => i * 7919 + seed - 32768);
        for (let i = 0; i < total; i++) {
          const bar = Math.floor((i * expected.length) / total);
          expected[bar] = Math.max(expected[bar]!, Math.abs(pcm[i]!) / 32768);
        }
        for (let i = 0; i < total; i += 73) addPeaks(peaks, pcm.subarray(i, i + 73), i, total);
      }
      expect(peaks).toEqual(expected);
    }
  });

  it('a onda guarda o pico de cada barra em dB', () => {
    const peaks = new Float32Array(4);
    addPeaks(peaks, Int16Array.from([100, -32_768]), 0, 8);
    addPeaks(peaks, Int16Array.from([0, 0, 33, 0]), 4, 8);
    expect([...peaks].map((p) => +p.toFixed(4))).toEqual([1, 0, 0, 0.001]);
    // 33/32768 é -60 dBFS: o piso da escala, quase zero.
    expect(waveformHeights(peaks).map((h) => +h.toFixed(2))).toEqual([1, 0, 0, 0]);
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
