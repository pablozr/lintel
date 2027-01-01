import { constants, setPriority } from 'node:os';
import { utilityProcess } from 'electron';

/** Um processo que cai no meio é começado de novo até este número de vezes antes de o job falhar. */
const MAX_ATTEMPTS = 3;
const EXIT_TIMEOUT_MS = 5_000;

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
    worker.stop();
  }
}

/** Uma sequência de pedidos, um por vez. Só repete o pedido em curso se o processo cair. */
export function createJobWorker<Job, Result>(workerPath: string, { name, service }: { name: string; service: string }, signal: AbortSignal) {
  let child: Electron.UtilityProcess | undefined;
  let detach: (() => void) | undefined;
  let closing: Promise<void> | undefined;
  let closed = false;
  let spawned = false;
  let rejectPending: ((reason: unknown) => void) | undefined;

  function stop() {
    if (closed) return;
    closed = true;
    signal.removeEventListener('abort', stop);
    rejectPending?.(signal.reason instanceof Error ? signal.reason : new Error('Cancelado.'));
    // Antes do spawn ainda não há processo para matar. O listener de spawn cuida disso.
    if (spawned) {
      detach?.();
      child?.kill();
    }
  }
  signal.addEventListener('abort', stop, { once: true });

  // A sessão só libera a próxima etapa com a saída confirmada, inclusive no plano paralelo.
  function close(): Promise<void> {
    if (closing) return closing;
    if (closed || !child) {
      stop();
      return Promise.resolve();
    }
    const current = child;
    closing = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`${name}: o processo não confirmou a saída em 5 segundos.`));
      }, EXIT_TIMEOUT_MS);
      function cleanup() {
        clearTimeout(timer);
        current.removeListener('exit', onExit);
        signal.removeEventListener('abort', onAbort);
      }
      function onExit() {
        cleanup();
        resolve();
      }
      function onAbort() {
        cleanup();
        reject(signal.reason);
      }
      current.once('exit', onExit);
      signal.addEventListener('abort', onAbort, { once: true });
      try {
        stop();
      } catch (error) {
        cleanup();
        reject(error);
      }
    });
    return closing;
  }

  function runOnce(job: Job): Promise<Result> {
    signal.throwIfAborted();
    if (closed || rejectPending) throw new Error(`${name}: processo encerrado ou ocupado.`);
    return new Promise((resolve, reject) => {
      const fresh = !child;
      child ??= utilityProcess.fork(workerPath, [], { serviceName: `Lintel: ${service}`, stdio: 'ignore' });
      const current = child;
      const receive = (message: { done: Result } | { error: string }) => {
        if (current !== child) return;
        rejectPending = undefined;
        if ('done' in message) resolve(message.done);
        else reject(new Error(`${name} falhou: ${message.error}`));
      };
      current.once('message', receive);
      rejectPending = (error) => {
        current.removeListener('message', receive);
        rejectPending = undefined;
        reject(error);
      };
      const send = () => {
        if (closed || current !== child) return;
        try {
          current.postMessage(job);
        } catch (error) {
          rejectPending?.(error);
        }
      };
      if (!fresh) return send();
      let fatal: string | undefined;
      // Sem quem ouça, o `error` do Electron (falta de memória no processo) vira exceção no main. A
      // saída vem depois dele e trata como queda. Só ela tira o ouvinte: o `error` pode chegar depois do `stop`.
      const onError = (type: string) => (fatal = type);
      current.on('error', onError);
      current.once('exit', () => current.removeListener('error', onError));
      function onExit(code: number) {
        detach?.();
        child = undefined;
        spawned = false;
        rejectPending?.(new WorkerCrash(name, code, fatal));
      }
      detach = () => {
        current.removeListener('spawn', onSpawn);
        current.removeListener('exit', onExit);
        detach = undefined;
      };
      current.once('exit', onExit);
      function onSpawn() {
        spawned = true;
        if (closed) {
          detach?.();
          current.kill();
          return;
        }
        try {
          if (current.pid) setPriority(current.pid, constants.priority.PRIORITY_BELOW_NORMAL);
        } catch {
          // Sem permissão para baixar a prioridade: segue na normal.
        }
        send();
      }
      current.once('spawn', onSpawn);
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
  return { run, close, stop };
}

/** O processo saiu sem responder: o addon caiu ou alguém o matou. Vale começar de novo. */
class WorkerCrash extends Error {
  constructor(name: string, code: number, fatal?: string) {
    super(`${name} parou no meio (${fatal ? `erro fatal no processo: ${fatal}, ` : ''}código ${code}).`);
  }
}
