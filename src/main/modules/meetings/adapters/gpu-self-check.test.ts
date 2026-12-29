import { expect, it } from 'vitest';
import { assertSameResult, checkPattern } from './gpu-self-check';

it('aceita a mesma conta com outra escala e recusa outra conta ou NaN', () => {
  expect(() => assertSameResult('teste', [1, 2, 3], [2, 4, 6])).not.toThrow();
  expect(() => assertSameResult('teste', [3, -2, 1], [1, 2, 3])).toThrow('não confere com a CPU no teste');
  expect(() => assertSameResult('teste', [NaN, 2, 3], [1, 2, 3])).toThrow('não confere');
  expect(() => assertSameResult('teste', [0, 0, 0], [1, 2, 3])).toThrow('não confere');
});

it('repete o mesmo desenho em cada linha do lote', () => {
  const pattern = checkPattern(2, 80, 50);
  expect(pattern.subarray(0, 4_000)).toEqual(pattern.subarray(4_000));
});
