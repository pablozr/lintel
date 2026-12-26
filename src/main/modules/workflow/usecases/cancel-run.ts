import { message } from '../domain/run';
import type { WorkflowDeps } from '../ports';

/**
 * Para uma execução. Rodando, o job recebe o sinal, encerra o provedor e desfaz o que ela mudou.
 * Ainda na fila, ela só deixa de rodar.
 */
export async function cancelRun(deps: WorkflowDeps, runId: string): Promise<void> {
  const run = deps.chat.getRun(runId);
  if (!run || (run.state !== 'na-fila' && run.state !== 'rodando')) return;
  if (run.state === 'na-fila') {
    deps.chat.updateRun(run.id, { state: 'cancelado' });
    deps.chat.addMessage(run.projectId, run.stage, message('sistema', run.provider, 'Execução cancelada antes de começar.', run.id, run.model));
    deps.emit({ runId: run.id, projectId: run.projectId, stage: run.stage, event: { type: 'estado', state: 'cancelado' } });
  }
  if (run.jobId) await deps.queue.cancel(run.jobId);
}
