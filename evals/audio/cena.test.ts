import { describe, expect, it } from 'vitest';
import { lerFalas, linhaDoTempo, montarOnline, montarPresencial } from './cena';
import { TAXA } from './sinal';

const referencia = {
  falantes: { A: 'Bia' },
  segmentos: [
    { inicioMs: 0, fimMs: 2000, falante: 'voce', trilha: 'mic', texto: 'oi' },
    { inicioMs: 2500, fimMs: 4000, falante: 'A', trilha: 'sistema', texto: 'olá' },
    { inicioMs: 3800, fimMs: 5000, falante: 'voce', trilha: 'mic', texto: 'então' },
  ],
};
const clipes = [2, 3, 2].map((s) => new Float32Array(s * TAXA).fill(0.1));

describe('cena', () => {
  const postas = linhaDoTempo(lerFalas(referencia, 'Rafa'), clipes);

  it('tira os tempos do áudio e mantém as pausas e as sobreposições do roteiro', () => {
    expect(postas.map((p) => [p.fala.falante, p.inicio, p.fim])).toEqual([
      ['Rafa', 1, 3],
      ['Bia', 3.5, 6.5],
      ['Rafa', 5.3, 7.3],
    ]);
  });

  it('põe cada trilha no lugar e repete a cena com a mesma semente', () => {
    const montar = () => montarOnline(postas, { eco: false, semente: 1, codec: (x) => x });
    const cena = montar();
    const em = Math.round(4 * TAXA);
    expect(Math.abs(cena.sistema![em]!)).toBeGreaterThan(0.01);
    expect(Math.abs(cena.mic[em]!)).toBeLessThan(0.01);
    expect(Math.abs(cena.mic[2 * TAXA]!)).toBeGreaterThan(0.01);
    expect(cena.sistema![2 * TAXA]).toBe(0);
    expect(cena.mic).toEqual(montar().mic);
  });

  it('com eco, a fala do outro chega ao microfone', () => {
    const energia = (eco: boolean) => {
      const { mic } = montarOnline(postas, { eco, semente: 1, codec: (x) => x });
      return mic.subarray(4 * TAXA, 5 * TAXA).reduce((s, v) => s + v * v, 0);
    };
    expect(energia(true)).toBeGreaterThan(energia(false) * 4);
  });

  it('presencial tem uma trilha só', () => {
    const cena = montarPresencial(postas, 1);
    expect(cena.sistema).toBeUndefined();
    for (const segundo of [2, 4]) {
      const trecho = cena.mic.subarray(segundo * TAXA, (segundo + 1) * TAXA);
      expect(trecho.reduce((s, v) => s + v * v, 0) / TAXA).toBeGreaterThan(0.0001);
    }
  });
});
