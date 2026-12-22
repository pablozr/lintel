import { describe, expect, it } from 'vitest';
import { relogio } from './deriva';

const pedaco = (s: number, ms: number) => ({ sample: s * 16_000, perfNow: ms });

describe('relógio da captura', () => {
  it('sem perda, as amostras acompanham o relógio', () => {
    expect(relogio([pedaco(0, 1000), pedaco(1, 2010), pedaco(2, 2995)])).toEqual({ relogioS: 1.995, amostrasS: 2, buracos: [] });
  });

  it('aponta onde o áudio parou de chegar', () => {
    expect(relogio([pedaco(0, 0), pedaco(1, 1000), pedaco(2, 9000)]).buracos).toEqual([{ noSegundo: 1, faltamS: 7 }]);
  });
});
