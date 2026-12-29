import { expect, it } from 'vitest';
import { decodeTdt, type Joint } from './tdt-decode';

const BLANK = 8_192;
const LOGITS = BLANK + 6;
const vocabulary = ['a', 'b', 'c'];

/** Um modelo de mentira: o primeiro valor do quadro diz o token e o segundo, o pulo. */
const scripted: Joint = async ({ encoder, targets, states }) => {
  const logits = new Float32Array(targets.length * LOGITS);
  const next = states.map((state) => state.slice()) as [Float32Array, Float32Array];
  targets.forEach((_, row) => {
    logits[row * LOGITS + encoder[row * 1_024]!] = 1;
    logits[row * LOGITS + BLANK + 1 + encoder[row * 1_024 + 1]!] = 1;
    next[0][row * 640]! += 1;
  });
  return { logits, states: next };
};

function chunk(...steps: [token: number, skip: number][]) {
  const values = new Float32Array(steps.length * 1_024);
  steps.forEach(([token, skip], frame) => values.set([token, skip], frame * 1_024));
  return { frames: steps.length, values };
}

it('anda o pulo que o modelo pede e marca o tempo de cada token', async () => {
  const [result] = await decodeTdt([chunk([0, 2], [2, 1], [1, 1])], scripted, vocabulary);
  expect(result).toEqual({ tokens: ['a', 'b'], timestamps: [0, 0.16], durations: [0.16, 0.08] });
});

it('decodifica pedaços de tamanhos diferentes juntos como faria um por vez', async () => {
  const chunks = [chunk([0, 1], [BLANK, 1], [1, 1]), chunk([2, 1]), { frames: 0, values: new Float32Array() }];
  const together = await decodeTdt(chunks, scripted, vocabulary);
  const alone = await Promise.all(chunks.map(async (one) => (await decodeTdt([one], scripted, vocabulary))[0]));
  expect(together).toEqual(alone);
  expect(together.map((r) => r.tokens)).toEqual([['a', 'b'], ['c'], []]);
});

it('não fica preso num quadro que nunca pula', async () => {
  const [stuck, silent] = await decodeTdt([chunk([0, 0], [1, 1]), chunk([BLANK, 0], [1, 1])], scripted, vocabulary);
  expect(stuck!.tokens).toEqual(['a', 'a', 'a', 'a', 'a', 'b']);
  expect(silent!.tokens).toEqual(['b']);
});

it('só guarda o estado do texto quando sai um token', async () => {
  const seen: number[] = [];
  const spy: Joint = (step) => {
    seen.push(step.states[0][0]!);
    return scripted(step);
  };
  await decodeTdt([chunk([BLANK, 1], [0, 1], [BLANK, 1])], spy, vocabulary);
  expect(seen).toEqual([0, 0, 1]);
});
