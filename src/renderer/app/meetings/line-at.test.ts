import { describe, expect, it } from 'vitest';
import { lineAt } from './line-at';

describe('lineAt', () => {
  const lines = [
    { start: 73.2, end: 81.1 },
    { start: 81.8, end: 88.2 },
    { start: 88.4, end: 93.4 },
    { start: 100.1, end: 104 },
  ];

  it('o segundo citado é o do começo da fala, mesmo com a anterior ainda tocando', () => {
    expect(lineAt(lines, 88)).toBe(2);
    expect(lineAt(lines, 73)).toBe(0);
  });

  it('no meio de uma fala é ela; no silêncio, a última que começou', () => {
    expect(lineAt(lines, 85)).toBe(1);
    expect(lineAt(lines, 97)).toBe(2);
    expect(lineAt(lines, 500)).toBe(3);
  });

  it('com duas falas no mesmo segundo, o começo exato escolhe a certa', () => {
    const both = [
      { start: 12.1, end: 14 },
      { start: 12.6, end: 16 },
    ];
    expect(lineAt(both, 12.6)).toBe(1);
    expect(lineAt(both, 12)).toBe(0);
  });

  it('duas vozes no mesmo instante: o texto da busca escolhe a fala, e texto que sumiu não marca nenhuma', () => {
    const both = [
      { start: 12, end: 14, text: 'Concordo.' },
      { start: 12, end: 14, text: ' Não concordo. ' },
    ];
    expect(lineAt(both, 12, 'Não concordo.')).toBe(1);
    expect(lineAt(both, 12, 'Frase de antes.')).toBeNull();
    expect(lineAt([], 12, 'Concordo.')).toBeNull();
  });

  it('antes de todas é a primeira, e sem falas não há nenhuma', () => {
    expect(lineAt(lines, 2)).toBe(0);
    expect(lineAt([], 2)).toBeNull();
  });
});
