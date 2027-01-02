import { expect, it, vi } from 'vitest';
import { whileLocked } from './while-locked';

it('só repete o erro do `index.lock`: outro erro sai na primeira vez', async () => {
  const other = vi.fn(async () => Promise.reject(new Error('fatal: pathspec sem arquivo')));
  await expect(whileLocked(other)).rejects.toThrow('pathspec');
  expect(other).toHaveBeenCalledOnce();

  const mixed = vi.fn(async () => undefined).mockRejectedValueOnce(new Error("Unable to create 'x/.git/index.lock': File exists.")).mockRejectedValueOnce(new Error('disco cheio'));
  await expect(whileLocked(mixed)).rejects.toThrow('disco cheio');
  expect(mixed).toHaveBeenCalledTimes(2);
});
