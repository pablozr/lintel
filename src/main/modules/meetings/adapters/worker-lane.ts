import { Worker, type MessagePort } from 'node:worker_threads';

// Uma thread com um modelo aberto. O `run` do ONNX Runtime trava a thread que o chama: cada modelo que
// precisa andar ao mesmo tempo que os outros fica na sua. Os pedidos são respondidos na ordem em que chegam.

type Request = { id: number; request: unknown };
/** A thread avisa uma vez que o modelo abriu, ou por que não abriu. */
type Opened = { opened: true } | { opened: false; error: string };
type Reply = { id: number; result: unknown } | { id: number; error: string };

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** O lado de quem pede. */
export class WorkerLane {
  /** O modelo abriu. */
  readonly ready: Promise<void>;
  private readonly waiting = new Map<number, { resolve: (value: never) => void; reject: (error: Error) => void }>();
  private readonly worker: Worker;
  private last = 0;
  private failure: Error | null = null;

  constructor(file: string, models: unknown, name: string) {
    this.worker = new Worker(file, { workerData: models });
    let settle!: { open: () => void; fail: (error: Error) => void };
    this.ready = new Promise((open, reject) => (settle = { open, fail: reject }));
    // Quem não espera a abertura recebe a falha no primeiro pedido.
    this.ready.catch(() => {});
    this.worker.on('message', (reply: Opened | Reply) => {
      if ('opened' in reply) {
        if (reply.opened) settle.open();
        else settle.fail(new Error(reply.error));
        return;
      }
      const request = this.waiting.get(reply.id);
      this.waiting.delete(reply.id);
      if ('error' in reply) request?.reject(new Error(reply.error));
      else request?.resolve(reply.result as never);
    });
    const fail = (error: Error) => {
      this.failure ??= error;
      settle.fail(this.failure);
      for (const { reject } of this.waiting.values()) reject(this.failure);
      this.waiting.clear();
    };
    // Sem ouvinte, um erro da thread derrubaria o processo antes de alguém pedir algo.
    this.worker.on('error', fail);
    this.worker.on('exit', () => fail(new Error(`A thread de ${name} parou.`)));
  }

  ask<Result>(request: unknown): Promise<Result> {
    if (this.failure) return Promise.reject(this.failure);
    const id = ++this.last;
    const reply = new Promise<Result>((resolve, reject) => this.waiting.set(id, { resolve, reject }));
    // Quem pediu só espera a resposta mais tarde: sem isto, uma falha antes disso derrubaria o processo.
    reply.catch(() => {});
    this.worker.postMessage({ id, request } satisfies Request);
    return reply;
  }
}

/** O lado da thread. Se o modelo não abrir, cada pedido recebe a falha. */
export function answerLane(port: MessagePort, opened: Promise<(request: never) => Promise<unknown>>): void {
  opened.then(
    () => port.postMessage({ opened: true } satisfies Opened),
    (error: unknown) => port.postMessage({ opened: false, error: messageOf(error) } satisfies Opened),
  );
  let previous = Promise.resolve();
  port.on('message', ({ id, request }: Request) => {
    previous = previous.then(async () => {
      try {
        const answer = await opened;
        port.postMessage({ id, result: await answer(request as never) } satisfies Reply);
      } catch (error) {
        port.postMessage({ id, error: messageOf(error) } satisfies Reply);
      }
    });
  });
}
