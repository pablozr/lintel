import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { coalescer } from './coalesce';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup() {
  const applied: string[][] = [];
  return { applied, queue: coalescer<string>((items) => applied.push(items), 50) };
}

it('entrega o primeiro na hora e junta a rajada, na ordem', () => {
  const { applied, queue } = setup();
  queue.push('a');
  queue.push('b');
  queue.push('c');
  expect(applied).toEqual([['a']]);
  vi.advanceTimersByTime(50);
  expect(applied).toEqual([['a'], ['b', 'c']]);
});

it('depois de uma pausa volta a entregar na hora, sem deixar timer ligado', () => {
  const { applied, queue } = setup();
  queue.push('a');
  vi.advanceTimersByTime(50);
  expect(vi.getTimerCount()).toBe(0);
  queue.push('b');
  expect(applied).toEqual([['a'], ['b']]);
});

it('flush entrega o que esperava uma vez só', () => {
  const { applied, queue } = setup();
  queue.push('a');
  queue.push('b');
  queue.flush();
  vi.advanceTimersByTime(200);
  expect(applied).toEqual([['a'], ['b']]);
});

it('drop joga fora o que esperava e desliga o timer', () => {
  const { applied, queue } = setup();
  queue.push('a');
  queue.push('b');
  queue.drop();
  expect(vi.getTimerCount()).toBe(0);
  expect(applied).toEqual([['a']]);
});
