import type { WorkflowDeps } from '../ports';

/** Joga fora as perguntas abertas desta geração e guarda o que já foi respondido. */
export function skipHunches({ hunches }: Pick<WorkflowDeps, 'hunches'>, runId: string): void {
  hunches.store.save(runId, (hunches.store.questions(runId) ?? []).filter((hunch) => hunch.answer !== undefined));
}
