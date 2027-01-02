import type { WorkflowDeps } from '../ports';

/** Fecha as perguntas abertas desta geração como "Não sei". Elas ficam: a ligação com as decisões manda todas, para não revelar quais foram respondidas. */
export function skipHunches({ hunches }: Pick<WorkflowDeps, 'hunches'>, runId: string): void {
  hunches.store.save(runId, (hunches.store.questions(runId) ?? []).map((hunch) => ({ ...hunch, answer: hunch.answer ?? null })));
}
