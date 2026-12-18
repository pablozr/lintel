import { constants, setPriority } from 'node:os';
import { utilityProcess } from 'electron';

/** Um processo que cai no meio é começado de novo até este número de vezes antes de o job falhar. */
const MAX_ATTEMPTS = 3;

/**
 * Roda um job num `utilityProcess` de prioridade baixa que manda uma mensagem só, `{ done }` ou
 * `{ error }`, e é encerrado em seguida. O addon nativo que cai leva só o processo, que é começado
 * de novo (ADR-0015, ADR-0026). `name` vai nas mensagens de erro, como "A separação de falantes";
 * `service`, no Gerenciador de Tarefas.
 */
export async function runJobWorker<Job, Result>(
  workerPath: string,
  names: { name: string; service: string },
  job: Job,
  signal: AbortSignal,
): Promise<Result> {
  const { name } = names;
  for (let attempt = 1; ; attempt++) {
    try {
      return await runOnce<Job, Result>(workerPath, names, job, signal);
    } catch (error) {
      if (!(error instanceof WorkerCrash) || attempt >= MAX_ATTEMPTS) throw error;
      console.error(`${name}: o processo caiu (tentativa ${attempt} de ${MAX_ATTEMPTS}). Começando de novo.`);
    }
  }
}

function runOnce<Job, Result>(workerPath: string, { name, service }: { name: string; service: string }, job: Job, signal: AbortSignal): Promise<Result> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(workerPath, [], { serviceName: `Lintel: ${service}`, stdio: 'ignore' });
    let settled = false;
    const finish = (result: { value: Result } | Error) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', abort);
      child.kill();
      if (result instanceof Error) reject(result);
      else resolve(result.value);
    };
    const abort = () => finish(signal.reason instanceof Error ? signal.reason : new Error('Cancelado.'));
    signal.addEventListener('abort', abort, { once: true });
    child.once('spawn', () => {
      try {
        if (child.pid) setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
      } catch {
        // Sem permissão para baixar a prioridade: segue na normal.
      }
      child.postMessage(job);
    });
    child.on('message', (message: { done: Result } | { error: string }) => {
      if ('done' in message) finish({ value: message.done });
      else finish(new Error(`${name} falhou: ${message.error}`));
    });
    child.once('exit', (code) => finish(new WorkerCrash(name, code)));
  });
}

/** O processo saiu sem responder: o addon caiu ou alguém o matou. Vale começar de novo. */
class WorkerCrash extends Error {
  constructor(name: string, code: number) {
    super(`${name} parou no meio (código ${code}).`);
  }
}
