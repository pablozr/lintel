import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noPositions } from '../../../shared/diagram-positions';
import { PositionSaver } from './position-saver';

describe('PositionSaver', () => {
  const at = (x: number) => ({ ...noPositions(), LR: { a: { x, y: 0 } } });
  let saved: [string, number | undefined, boolean][];
  let saver: PositionSaver;
  let accepts: boolean;

  beforeEach(() => {
    vi.useFakeTimers();
    saved = [];
    accepts = true;
    saver = new PositionSaver(async (id, positions, commit) => {
      saved.push([id, positions.LR['a']?.x, commit]);
      return accepts;
    });
  });
  afterEach(() => vi.useRealTimers());

  it('junta os arrastes seguidos numa gravação, sem commit', async () => {
    saver.move('p', at(1));
    saver.move('p', at(2));
    await vi.advanceTimersByTimeAsync(400);
    expect(saved).toEqual([['p', 2, false]]);
  });

  it('sair logo depois de soltar grava no projeto certo, com commit, uma vez', async () => {
    saver.move('p', at(3));
    await saver.leave();
    await saver.leave();
    await vi.advanceTimersByTimeAsync(400);
    expect(saved).toEqual([['p', 3, true]]);
  });

  it('o que foi recusado não é gravado depois, ao sair', async () => {
    accepts = false;
    saver.move('p', at(1));
    await saver.write();
    accepts = true;
    await saver.leave();
    expect(saved).toEqual([['p', 1, false]]);
  });

  it('mexer em outro projeto fecha o anterior antes', async () => {
    saver.move('p', at(1));
    await vi.advanceTimersByTimeAsync(400);
    saver.move('q', at(2));
    await saver.leave();
    expect(saved).toEqual([
      ['p', 1, false],
      ['p', 1, true],
      ['q', 2, true],
    ]);
  });
});
