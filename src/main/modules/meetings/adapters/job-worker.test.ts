import { EventEmitter, getEventListeners } from 'node:events';
import { beforeEach, expect, it, vi } from 'vitest';
import { createJobWorker } from './job-worker';

const fork = vi.hoisted(() => vi.fn());
vi.mock('electron', () => ({ utilityProcess: { fork } }));

class Child extends EventEmitter {
  pid = undefined;
  postMessage = vi.fn();
  kill = vi.fn(() => true);
}

const children: Child[] = [];
beforeEach(() => {
  children.length = 0;
  fork.mockReset().mockImplementation(() => {
    const child = new Child();
    children.push(child);
    queueMicrotask(() => child.emit('spawn'));
    return child;
  });
});

const names = { name: 'A separação de falantes', service: 'teste' };
/** O Electron avisa o erro fatal e, depois, a saída. */
const die = (child: Child) => {
  child.emit('error', 'FatalError', 'v8', '{}');
  child.emit('exit', 134);
};
const tick = () => new Promise((resolve) => setImmediate(resolve));

it('erro fatal do processo recomeça o pedido e, na terceira vez, o rejeita sem deixar ouvintes', async () => {
  const signal = new AbortController().signal;
  const worker = createJobWorker('worker.js', names, signal);
  const failed = expect(worker.run({})).rejects.toThrow('A separação de falantes parou no meio (erro fatal no processo: FatalError, código 134).');
  for (let i = 0; i < 3; i++) {
    await tick();
    die(children[i]!);
  }
  await failed;
  expect(fork).toHaveBeenCalledTimes(3);
  expect(children[2]!.eventNames()).toEqual([]);

  const next = worker.run({});
  await tick();
  children[3]!.emit('message', { done: 'ok' });
  await expect(next).resolves.toBe('ok');
  worker.stop();
  expect(getEventListeners(signal, 'abort')).toEqual([]);
});

it('erro fatal depois de parar o processo não vira exceção no main', async () => {
  const worker = createJobWorker('worker.js', names, new AbortController().signal);
  const pending = worker.run({});
  await tick();
  children[0]!.emit('message', { done: 1 });
  await pending;
  worker.stop();
  expect(() => die(children[0]!)).not.toThrow();
});

it('erro fatal antes de o processo abrir também recomeça o pedido', async () => {
  fork.mockImplementationOnce(() => {
    const child = new Child();
    children.push(child);
    queueMicrotask(() => die(child));
    return child;
  });
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  const worker = createJobWorker('worker.js', names, new AbortController().signal);
  const pending = worker.run({});
  await tick();
  children[1]!.emit('message', { done: 'ok' });
  await expect(pending).resolves.toBe('ok');
  expect(children[0]!.postMessage).not.toHaveBeenCalled();
  worker.stop();
  quiet.mockRestore();
});

it('cancelar entre o erro fatal e a saída encerra o pedido sem abrir outro processo', async () => {
  const abort = new AbortController();
  const worker = createJobWorker('worker.js', names, abort.signal);
  const pending = worker.run({});
  const check = expect(pending).rejects.toThrow('cancelado');
  await tick();
  children[0]!.emit('error', 'FatalError', 'v8', '{}');
  abort.abort(new Error('cancelado'));
  children[0]!.emit('exit', 134);
  await check;
  await tick();
  expect(fork).toHaveBeenCalledTimes(1);
  expect(children[0]!.eventNames()).toEqual([]);
});
