import { message } from '../domain/run';
import type { WorkflowDeps } from '../ports';
import { linkHunches } from './link-hunches';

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
    // A geração anterior esperava a revisão automática sair da fila para ligar o palpite. Nunca rejeita, e o cancelamento não espera.
    // O pedido da pessoa não entra: ele pode ser de um provedor que não viu as decisões.
    const own = deps.chat.messages(run.projectId, run.stage).some((m) => m.role === 'voce' && m.runId === run.id);
    if (!own) void linkHunches(deps, run.id, run.projectId);
  }
  if (run.jobId) await deps.queue.cancel(run.jobId);
}
