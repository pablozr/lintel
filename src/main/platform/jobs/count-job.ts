import { setTimeout as sleep } from 'node:timers/promises';
import type { JobHandler } from './job-queue';

/** Job falso da fase 1: conta até `total`, um passo por vez, com checkpoint a cada passo. */
export const COUNT_JOB = 'teste:contar';

export interface CountJobInput {
  total: number;
  stepMs: number;
}

export interface CountJobCheckpoint {
  done: number;
}

/** `onStep` deixa o teste (e o smoke) ver de qual passo o job retomou. */
export function countJob(onStep?: (step: number) => void): JobHandler<CountJobInput, CountJobCheckpoint> {
  return async (input, ctx) => {
    for (let step = (ctx.checkpoint?.done ?? 0) + 1; step <= input.total; step++) {
      await sleep(input.stepMs, undefined, { signal: ctx.signal });
      onStep?.(step);
      ctx.save({ done: step }, step / input.total);
    }
  };
}
