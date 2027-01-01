import { setTimeout as sleep } from 'node:timers/promises';
import type { WorkflowDeps } from '../ports';

const ATTEMPTS = 5;

/** Apaga os palpites e insiste até o texto sair do disco. False: outro programa seguiu lendo o banco. */
export async function clearHunches({ hunches }: Pick<WorkflowDeps, 'hunches'>, pauseMs = 300): Promise<boolean> {
  for (let attempt = 1; !hunches.store.clear(); attempt++) {
    if (attempt === ATTEMPTS) return false;
    await sleep(pauseMs);
  }
  return true;
}
