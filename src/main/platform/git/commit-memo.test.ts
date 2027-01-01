import { expect, it, vi } from 'vitest';
import { CommitMemo } from './commit-memo';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);

it('leituras iguais ao mesmo tempo, e depois, usam uma só consulta', async () => {
  const memo = new CommitMemo<number>();
  const load = vi.fn(async () => 7);
  expect(await Promise.all([memo.get([A], ['x'], load), memo.get([A], ['x'], load)])).toEqual([7, 7]);
  expect(await memo.get([A], ['x'], load)).toBe(7);
  expect(load).toHaveBeenCalledTimes(1);
  await memo.get([B], ['x'], load);
  await memo.get([A], ['y'], load);
  expect(load).toHaveBeenCalledTimes(3);
});

it('nome que pode mudar de commit (HEAD, branch, hash curto) nunca é guardado', async () => {
  const memo = new CommitMemo<number>();
  const load = vi.fn(async () => 7);
  for (const ref of ['HEAD', 'main', 'aaaaaaa']) {
    await memo.get([A, ref], [], load);
    await memo.get([A, ref], [], load);
  }
  expect(load).toHaveBeenCalledTimes(6);
});

it('a falha não fica guardada, e o mais antigo sai quando passa do limite', async () => {
  const memo = new CommitMemo<number>(1);
  const load = vi.fn(async () => 7).mockRejectedValueOnce(new Error('git'));
  await expect(memo.get([A], [], load)).rejects.toThrow('git');
  expect(await memo.get([A], [], load)).toBe(7);
  await memo.get([B], [], load);
  await memo.get([A], [], load);
  expect(load).toHaveBeenCalledTimes(4);
});
