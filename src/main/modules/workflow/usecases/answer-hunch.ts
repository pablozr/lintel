import type { HunchRound } from '../../../../shared/contracts';
import type { WorkflowDeps } from '../ports';
import { openRound } from './ask-hunches';

/** Guarda o palpite. Com a geração já terminada não grava: a pessoa pode ter visto a escolha do arquiteto. */
export function answerHunch(deps: Pick<WorkflowDeps, 'chat' | 'hunches'>, runId: string, question: string, choice: string | null): HunchRound | null {
  const run = deps.chat.getRun(runId);
  if (run?.state !== 'na-fila' && run?.state !== 'rodando') return null;
  const questions = deps.hunches.store.questions(runId) ?? [];
  const hunch = questions.find((other) => other.question === question && other.answer === undefined);
  if (hunch) {
    if (choice !== null && !hunch.options.includes(choice)) throw new TypeError('opção inválida');
    hunch.answer = choice;
    deps.hunches.store.save(runId, questions);
  }
  return openRound(deps, runId);
}
