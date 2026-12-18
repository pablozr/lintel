import { describe, expect, it } from 'vitest';
import { calibrationPairs, evaluateThresholds, proposeThresholds, type CalibrationClip, type CalibrationPair } from './voice-calibration';

/** Um vetor no plano com o ângulo dado: o cosseno entre dois deles é o cosseno da diferença. */
const at = (degrees: number) => [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
const clip = (person: string, take: string, degrees: number, channel: 'microfone' | 'sistema' = 'microfone'): CalibrationClip => ({
  person,
  channel,
  take,
  centroid: at(degrees),
});
const pair = (same: boolean, score: number): CalibrationPair => ({
  channel: 'microfone',
  a: { person: 'a', take: '1' },
  b: { person: same ? 'a' : 'b', take: '2' },
  same,
  score,
});

describe('pares da calibração', () => {
  it('compara só trechos do mesmo canal e marca a mesma pessoa', () => {
    const pairs = calibrationPairs([
      clip('ana', '1', 0),
      clip('ana', '2', 10),
      clip('bia', '1', 90),
      clip('ana', '1', 0, 'sistema'),
    ]);
    expect(pairs).toHaveLength(3);
    expect(pairs.filter((p) => p.same).map((p) => p.score.toFixed(3))).toEqual([Math.cos(Math.PI / 18).toFixed(3)]);
    expect(pairs.every((p) => p.channel === 'microfone')).toBe(true);
  });
});

describe('limiares propostos', () => {
  it('o alto passa o par de pessoas diferentes mais parecido com folga, e a dúvida cobre a mesma pessoa', () => {
    const pairs = [pair(false, 0.31), pair(false, 0.42), pair(true, 0.62), pair(true, 0.8), pair(true, 0.9)];
    // A dúvida nunca passa do alto: aqui a mesma pessoa já está toda acima dele.
    expect(proposeThresholds(pairs, { coverage: 1 })).toEqual({ high: 0.5, doubt: 0.5 });
    expect(proposeThresholds(pairs, { margin: 0.2, coverage: 1 })).toEqual({ high: 0.65, doubt: 0.6 });
  });

  it('sem pares de um dos lados, não propõe nada', () => {
    expect(proposeThresholds([pair(true, 0.8)])).toBeNull();
    expect(proposeThresholds([pair(false, 0.3)])).toBeNull();
  });
});

describe('avaliação de limiares', () => {
  it('conta o que vem preenchido, o que pergunta, o que perde e os nomes errados com certeza', () => {
    const pairs = [pair(true, 0.9), pair(true, 0.6), pair(true, 0.4), pair(false, 0.3), pair(false, 0.6), pair(false, 0.8)];
    const report = evaluateThresholds(pairs, { high: 0.75, doubt: 0.55 });
    expect(report).toMatchObject({ samePairs: 3, otherPairs: 3, sameSure: 1, sameAsked: 1, sameMissed: 1, otherAsked: 1 });
    expect(report.otherSure.map((p) => p.score)).toEqual([0.8]);
  });
});
