import { expect, it, vi } from 'vitest';
import { clearHunches } from './clear-hunches';

const deps = (clear: () => boolean) => ({ hunches: { enabled: () => true, store: { clear } } }) as never;

it('espera quem está lendo o banco terminar', async () => {
  const clear = vi.fn(() => clear.mock.calls.length === 3);
  expect(await clearHunches(deps(clear), 0)).toBe(true);
  expect(clear).toHaveBeenCalledTimes(3);
});

it('desiste e avisa quando o banco continua ocupado', async () => {
  const clear = vi.fn(() => false);
  expect(await clearHunches(deps(clear), 0)).toBe(false);
  expect(clear).toHaveBeenCalledTimes(5);
});
