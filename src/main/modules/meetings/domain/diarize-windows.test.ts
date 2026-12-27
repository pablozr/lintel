import { describe, expect, it } from 'vitest';
import { assembleTurns, completeLinkage, localVoices, strongestClasses, WINDOW_SAMPLES, windowStarts, type Segmentation } from './diarize-windows';

const FRAMES = 589;
const HOP = 32_000;
const SECOND = 16_000;

/** Janelas de uma conversa em que `speakerAt` diz quem fala em cada segundo (a classe do modelo). */
function conversation(samples: number, classAt: (second: number) => number): Segmentation {
  const starts = windowStarts(samples, HOP);
  const classes = new Uint8Array(starts.length * FRAMES);
  starts.forEach((start, window) => {
    for (let frame = 0; frame < FRAMES; frame++) {
      const at = start + (frame / FRAMES) * WINDOW_SAMPLES;
      if (at < samples) classes[window * FRAMES + frame] = classAt(at / SECOND);
    }
  });
  return { windows: starts.length, frames: FRAMES, classes };
}

it('cobre o áudio todo com janelas, e um áudio curto com uma só', () => {
  expect(windowStarts(0, HOP)).toEqual([]);
  expect(windowStarts(5 * SECOND, HOP)).toEqual([0]);
  expect(windowStarts(13 * SECOND, HOP)).toEqual([0, 32_000, 64_000]);
});

it('fica com a classe mais provável de cada quadro', () => {
  expect([...strongestClasses(Float32Array.from([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3]))]).toEqual([1, 6]);
});

it('só usa a voz de quem fala sozinho', () => {
  // De 0 a 4 s fala o primeiro; de 4 a 6 s os dois juntos; depois, o segundo.
  const voices = localVoices(conversation(10 * SECOND, (s) => (s < 4 ? 1 : s < 6 ? 4 : 2)), HOP);
  expect(voices.map((v) => [v.speaker, v.ranges.map((r) => r.map((n) => Math.round(n / SECOND)))])).toEqual([
    [0, [[0, 4]]],
    [1, [[6, 10]]],
  ]);
});

it('acha as mesmas vozes com a segmentação em blocos', () => {
  const whole = conversation(30 * SECOND, (s) => (s < 14 ? 1 : 2));
  const cut = 4;
  const block = (from: number, to: number): Segmentation => ({ windows: to - from, frames: FRAMES, classes: whole.classes.slice(from * FRAMES, to * FRAMES) });
  expect([...localVoices(block(0, cut), HOP), ...localVoices(block(cut, whole.windows), HOP, cut)]).toEqual(localVoices(whole, HOP));
});

describe('completeLinkage', () => {
  const at = (degrees: number) => Float64Array.of(Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180));

  it('junta o que está perto e respeita o limiar', () => {
    expect(completeLinkage([at(0), at(90), at(5), at(95)], -1, 0.5)).toEqual([0, 1, 0, 1]);
    expect(completeLinkage([at(0), at(90)], -1, 1.5)).toEqual([0, 0]);
  });

  it('obedece ao número de pessoas pedido', () => {
    expect(new Set(completeLinkage([at(0), at(2), at(4), at(90)], 3, 0.5)).size).toBe(3);
    expect(completeLinkage([at(0)], 3, 0.5)).toEqual([0]);
    expect(completeLinkage([], 3, 0.5)).toEqual([]);
  });

  it('termina com vetores iguais', () => {
    expect(completeLinkage(Array.from({ length: 20 }, () => at(30)), -1, 0.5)).toEqual(new Array(20).fill(0));
  });
});

describe('assembleTurns', () => {
  const samples = 30 * SECOND;
  // A pessoa A até 14 s e a B depois. O modelo as chama de 1 e 2 em toda janela.
  const segmentation = conversation(samples, (s) => (s < 14 ? 1 : 2));
  const voices = localVoices(segmentation, HOP);
  const embeddings = voices.map((voice) => (voice.speaker === 0 ? [1, 0] : [0, 1]));

  it('monta um turno por pessoa', () => {
    const turns = assembleTurns(segmentation, voices, embeddings, { samples, hop: HOP }, { count: -1, threshold: 0.5 });
    expect(turns.map((t) => [Math.round(t.start), Math.round(t.end)])).toEqual([
      [0, 14],
      [14, 30],
    ]);
    expect(turns[0]!.speaker).not.toBe(turns[1]!.speaker);
  });

  it('não inventa turno quando nenhuma voz serviu', () => {
    expect(assembleTurns(segmentation, voices, voices.map(() => null), { samples, hop: HOP }, { count: -1, threshold: 0.5 })).toEqual([]);
  });

  it('num áudio de até 10 s usa os falantes da própria janela', () => {
    const short = conversation(8 * SECOND, (s) => (s < 4 ? 1 : 2));
    const turns = assembleTurns(short, [], [], { samples: 8 * SECOND, hop: HOP }, { count: -1, threshold: 0.5 });
    expect(turns.map((t) => t.speaker)).toEqual([0, 1]);
  });
});
