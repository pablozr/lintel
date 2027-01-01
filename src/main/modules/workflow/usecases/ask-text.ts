import { randomUUID } from 'node:crypto';
import type { ProviderId } from '../../../../shared/contracts';
import type { AgentAskInput, AgentEvent, WorkflowDeps } from '../ports';

/** Uma pergunta só de texto (ADR-0053), numa pasta vazia que sai depois. Rejeita assim que o sinal aborta. */
export function askText(
  deps: Pick<WorkflowDeps, 'agents' | 'code'>,
  provider: ProviderId,
  folder: string,
  input: Omit<AgentAskInput, 'cwd'>,
): Promise<string> {
  const { signal } = input;
  const id = `${folder}-${randomUUID()}`;
  const asking = (async () => {
    try {
      const cwd = await deps.code.workspace.create(id, []);
      signal.throwIfAborted();
      return await textOf(deps.agents[provider].ask({ ...input, cwd }));
    } finally {
      // Sem esperar: o CLI pode segurar a pasta por um instante, e a resposta já está pronta.
      void deps.code.workspace.remove(id).catch((error: unknown) => console.error('A pasta da pergunta não saiu:', error));
    }
  })();
  // O provedor que não obedece ao cancelamento não prende a tela.
  return Promise.race([asking, whenAborted(signal)]);
}

async function textOf(events: AsyncIterable<AgentEvent>): Promise<string> {
  let text = '';
  for await (const event of events) {
    if (event.type === 'texto') text += event.text;
    else if (event.type === 'erro') throw new Error(event.message);
    else if (event.type === 'fim') return text;
  }
  throw new Error('A resposta parou no meio.');
}

function whenAborted(signal: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    const stop = () => reject(new Error('Cancelado.'));
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
  });
}
