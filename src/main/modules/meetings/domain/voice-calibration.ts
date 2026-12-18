import type { VoiceChannel } from '../../../../shared/contracts';
import { cosine } from './speakers';

/** Um trecho do conjunto de calibração (`evals/vozes/`): uma pessoa, por um canal, e o centroide da voz. */
export interface CalibrationClip {
  person: string;
  channel: VoiceChannel;
  /** O nome do arquivo, só para o relatório. */
  take: string;
  centroid: readonly number[];
}

/** Um par de trechos do mesmo canal: um faz o papel da voz salva, o outro o da reunião seguinte. */
export interface CalibrationPair {
  channel: VoiceChannel;
  a: { person: string; take: string };
  b: { person: string; take: string };
  same: boolean;
  score: number;
}

export interface Thresholds {
  high: number;
  doubt: number;
}

/**
 * Todos os pares de trechos do mesmo canal. Canais diferentes não se comparam: o app guarda uma voz
 * por pessoa e por canal (ADR-0019), e a sugestão só olha o canal da trilha.
 */
export function calibrationPairs(clips: readonly CalibrationClip[]): CalibrationPair[] {
  const pairs: CalibrationPair[] = [];
  for (let i = 0; i < clips.length; i++) {
    for (let j = i + 1; j < clips.length; j++) {
      const a = clips[i]!;
      const b = clips[j]!;
      if (a.channel !== b.channel) continue;
      pairs.push({
        channel: a.channel,
        a: { person: a.person, take: a.take },
        b: { person: b.person, take: b.take },
        same: a.person === b.person,
        score: cosine(a.centroid, b.centroid),
      });
    }
  }
  return pairs;
}

/** Arredonda para cima (ou para baixo) no passo de 0,05, que é a precisão que um conjunto pequeno sustenta. */
const STEP = 0.05;
const ceilStep = (x: number) => Math.ceil(x / STEP - 1e-9) * STEP;
const floorStep = (x: number) => Math.floor(x / STEP + 1e-9) * STEP;
const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Os limiares que o conjunto sustenta:
 * - o alto fica acima do par de pessoas diferentes mais parecido, com folga, porque um nome errado
 *   preenchido sozinho é o pior erro (eval: nenhum nome errado acima do limiar alto);
 * - o de dúvida deixa `coverage` dos pares da mesma pessoa pelo menos na faixa em que o app pergunta.
 * Sem pares de um dos lados, não há o que propor.
 */
export function proposeThresholds(
  pairs: readonly CalibrationPair[],
  options: { margin?: number; coverage?: number } = {},
): Thresholds | null {
  const margin = options.margin ?? 0.05;
  const coverage = options.coverage ?? 0.95;
  const same = pairs.filter((p) => p.same).map((p) => p.score).sort((x, y) => x - y);
  const other = pairs.filter((p) => !p.same).map((p) => p.score);
  if (!same.length || !other.length) return null;
  const high = Math.min(1, ceilStep(Math.max(...other) + margin));
  const quantile = same[Math.floor((1 - coverage) * same.length)]!;
  const doubt = Math.min(high, Math.max(0, floorStep(quantile)));
  return { high: round2(high), doubt: round2(doubt) };
}

export interface ThresholdReport {
  thresholds: Thresholds;
  samePairs: number;
  otherPairs: number;
  /** Mesma pessoa com o nome preenchido sozinho. */
  sameSure: number;
  /** Mesma pessoa na faixa de dúvida: o app pergunta. */
  sameAsked: number;
  /** Mesma pessoa abaixo da dúvida: vira pessoa nova. */
  sameMissed: number;
  /** Pessoas diferentes na faixa de dúvida: uma pergunta à toa. */
  otherAsked: number;
  /** Pessoas diferentes acima do limiar alto: nome errado preenchido. Tem que ser zero. */
  otherSure: CalibrationPair[];
}

/** Como um par de limiares se sai no conjunto. */
export function evaluateThresholds(pairs: readonly CalibrationPair[], thresholds: Thresholds): ThresholdReport {
  const same = pairs.filter((p) => p.same);
  const other = pairs.filter((p) => !p.same);
  return {
    thresholds,
    samePairs: same.length,
    otherPairs: other.length,
    sameSure: same.filter((p) => p.score >= thresholds.high).length,
    sameAsked: same.filter((p) => p.score >= thresholds.doubt && p.score < thresholds.high).length,
    sameMissed: same.filter((p) => p.score < thresholds.doubt).length,
    otherAsked: other.filter((p) => p.score >= thresholds.doubt && p.score < thresholds.high).length,
    otherSure: other.filter((p) => p.score >= thresholds.high).sort((x, y) => y.score - x.score),
  };
}
