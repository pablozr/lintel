import { describe, expect, it } from 'vitest';
import { planChunks, quietestMs, tokenWords } from './chunks';

const never = () => {
  throw new Error('não devia cortar fala');
};

describe('pedaços do Parakeet', () => {
  it('junta as falas até 10 s e corta no silêncio entre elas, com folga que não invade o vizinho', () => {
    const window = { startMs: 0, endMs: 30_000 };
    const speech = [
      { startMs: 1_000, endMs: 4_000 },
      { startMs: 4_500, endMs: 9_000 },
      { startMs: 9_100, endMs: 14_000 },
      { startMs: 20_000, endMs: 22_000 },
    ];
    expect(planChunks(window, speech, never)).toEqual([
      { startMs: 850, endMs: 9_050 },
      { startMs: 9_050, endMs: 14_150 },
      { startMs: 19_850, endMs: 22_150 },
    ]);
  });

  it('com 1 s de silêncio separa as falas e mantém os tempos e as margens nas duas pontas', () => {
    const window = { startMs: 60_000, endMs: 70_000 };
    const first = { startMs: 61_000, endMs: 63_000 };
    const second = { startMs: 64_000, endMs: 66_000 };
    expect(planChunks(window, [first, second], never)).toEqual([
      { startMs: 60_850, endMs: 63_150 },
      { startMs: 63_850, endMs: 66_150 },
    ]);
    expect(planChunks(window, [first, { ...second, startMs: 63_999 }], never)).toEqual([
      { startMs: 60_850, endMs: 66_150 },
    ]);
  });

  it('um silêncio de 2 s fecha o pedaço mesmo que caiba mais', () => {
    const chunks = planChunks({ startMs: 0, endMs: 10_000 }, [
      { startMs: 0, endMs: 2_000 },
      { startMs: 4_000, endMs: 6_000 },
    ], never);
    expect(chunks).toEqual([
      { startMs: 0, endMs: 2_150 },
      { startMs: 3_850, endMs: 6_150 },
    ]);
  });

  it('corta a fala longa no ponto mais quieto entre 4 s e 10 s, nunca fora disso', () => {
    const asked: [number, number][] = [];
    const chunks = planChunks({ startMs: 0, endMs: 25_000 }, [{ startMs: 0, endMs: 25_000 }], (from, to) => {
      asked.push([from, to]);
      return asked.length === 1 ? 7_000 : 0;
    });
    expect(asked).toEqual([
      [4_000, 10_000],
      [11_000, 17_000],
      [15_000, 21_000],
    ]);
    expect(chunks.map((c) => [c.startMs, c.endMs])).toEqual([
      [0, 7_000],
      [7_000, 11_000],
      [11_000, 15_000],
      [15_000, 25_000],
    ]);
  });

  it('sem falas, a janela inteira vai em pedaços; a fala fora da janela é recortada', () => {
    expect(planChunks({ startMs: 1_000, endMs: 5_000 }, [], never)).toEqual([{ startMs: 1_000, endMs: 5_000 }]);
    expect(planChunks({ startMs: 1_000, endMs: 5_000 }, [{ startMs: 0, endMs: 9_000 }], never)).toEqual([{ startMs: 1_000, endMs: 5_000 }]);
  });

  it('acha o quadro mais quieto do trecho', () => {
    const samples = new Int16Array(16 * 1_000).fill(1_000);
    samples.fill(0, 16 * 600, 16 * 650);
    expect(quietestMs(samples, 2_000, 2_100, 2_900)).toBe(2_625);
  });

  it('junta os tokens em palavras com o espaço da frente, e a pontuação fica na palavra', () => {
    const result = {
      tokens: [' No', ' preg', 'unt', 'es', ',', ' Ana', '.'],
      timestamps: [0, 0.24, 0.4, 0.56, 0.8, 1.12, 1.36],
      durations: [0.24, 0.16, 0.16, 0.24, 0.08, 0.24, 0.08],
    };
    expect(tokenWords(result, 10_000)).toEqual([
      { startMs: 10_000, endMs: 10_240, text: ' No' },
      { startMs: 10_240, endMs: 10_880, text: ' preguntes,' },
      { startMs: 11_120, endMs: 11_440, text: ' Ana.' },
    ]);
  });
});
