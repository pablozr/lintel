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
  const worker = createJobWorker<Job, Result>(workerPath, names, signal);
  try {
    return await worker.run(job);
  } finally {
    await worker.close();
  }
}

/** Uma sequência de pedidos, um por vez. Só repete o pedido em curso se o processo cair. */
export function createJobWorker<Job, Result>(workerPath: string, { name, service }: { name: string; service: string }, signal: AbortSignal) {
  let child: Electron.UtilityProcess | undefined;
  let exited = Promise.resolve();
  let closed = false;
  let rejectPending: ((reason: unknown) => void) | undefined;

  function close() {
    if (!closed) {
      closed = true;
      signal.removeEventListener('abort', close);
      rejectPending?.(signal.reason instanceof Error ? signal.reason : new Error('Cancelado.'));
      child?.kill();
    }
    return exited;
  }
  signal.addEventListener('abort', close, { once: true });

  function runOnce(job: Job): Promise<Result> {
    signal.throwIfAborted();
    if (closed || rejectPending) throw new Error(`${name}: processo encerrado ou ocupado.`);
    return new Promise((resolve, reject) => {
      const fresh = !child;
      const current = (child ??= utilityProcess.fork(workerPath, [], { serviceName: `Lintel: ${service}`, stdio: 'ignore' }));
      rejectPending = reject;
      current.once('message', (message: { done: Result } | { error: string }) => {
        rejectPending = undefined;
        if ('done' in message) resolve(message.done);
        else reject(new Error(`${name} falhou: ${message.error}`));
      });
      const send = () => {
        if (closed || current !== child) return;
        try {
          current.postMessage(job);
        } catch (error) {
          reject(error);
        }
      };
      if (!fresh) return send();
      exited = new Promise<void>((done) => {
        current.once('exit', (code) => {
          child = undefined;
          rejectPending?.(new WorkerCrash(name, code));
          rejectPending = undefined;
          done();
        });
      });
      current.once('spawn', () => {
        if (closed) {
          current.kill();
          return;
        }
        try {
          if (current.pid) setPriority(current.pid, constants.priority.PRIORITY_BELOW_NORMAL);
        } catch {
          // Sem permissão para baixar a prioridade: segue na normal.
        }
        send();
      });
    });
  }

  async function run(job: Job): Promise<Result> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await runOnce(job);
      } catch (error) {
        if (!(error instanceof WorkerCrash) || attempt >= MAX_ATTEMPTS) throw error;
        console.error(`${name}: o processo caiu (tentativa ${attempt} de ${MAX_ATTEMPTS}). Começando de novo.`);
      }
    }
  }
  return { run, close };
}

/** O processo saiu sem responder: o addon caiu ou alguém o matou. Vale começar de novo. */
class WorkerCrash extends Error {
  constructor(name: string, code: number) {
    super(`${name} parou no meio (código ${code}).`);
  }
}
