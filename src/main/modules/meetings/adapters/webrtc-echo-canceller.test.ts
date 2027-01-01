import { EventEmitter, getEventListeners } from 'node:events';
import { beforeEach, expect, it, vi } from 'vitest';
import type { EchoInput } from '../ports';
import { WebRtcEchoCanceller } from './webrtc-echo-canceller';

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
    return child;
  });
});

it('erro fatal do processo rejeita uma vez, limpa o sinal e o próximo trabalho abre outro', async () => {
  const canceller = new WebRtcEchoCanceller('echo-worker.js');
  const signal = new AbortController().signal;
  const failed = canceller.cancel({} as EchoInput, () => {}, signal);
  const check = expect(failed).rejects.toThrow('O cancelamento de eco parou no meio (erro fatal no processo: FatalError).');
  children[0]!.emit('spawn');
  children[0]!.emit('error', 'FatalError', 'v8', '{}');
  // Um segundo aviso e a saída, que o Electron ainda emite, não podem virar exceção no main.
  children[0]!.emit('error', 'FatalError', 'v8', '{}');
  children[0]!.emit('exit', 134);
  await check;
  expect(getEventListeners(signal, 'abort')).toEqual([]);

  const next = canceller.cancel({} as EchoInput, () => {}, signal);
  children[1]!.emit('spawn');
  children[1]!.emit('message', { done: true });
  await expect(next).resolves.toBeUndefined();
});

it('erro fatal depois de cancelar não vira exceção no main nem troca o motivo', async () => {
  const abort = new AbortController();
  const failed = new WebRtcEchoCanceller('echo-worker.js').cancel({} as EchoInput, () => {}, abort.signal);
  const check = expect(failed).rejects.toThrow('cancelado');
  children[0]!.emit('spawn');
  abort.abort(new Error('cancelado'));
  expect(() => children[0]!.emit('error', 'FatalError', 'v8', '{}')).not.toThrow();
  children[0]!.emit('exit', 134);
  await check;
  expect(children[0]!.kill).toHaveBeenCalledTimes(1);
});

it('cancelar antes de o processo nascer o mata assim que ele nasce, sem mandar o trabalho', async () => {
  const abort = new AbortController();
  const failed = new WebRtcEchoCanceller('echo-worker.js').cancel({} as EchoInput, () => {}, abort.signal);
  const child = children[0]!;
  // Como no Electron: antes do `spawn` não há processo, e o `kill` devolve false sem fazer nada.
  let alive = false;
  child.kill.mockImplementation(() => {
    const killed = alive;
    alive = false;
    return killed;
  });
  abort.abort(new Error('cancelado'));
  await expect(failed).rejects.toThrow('cancelado');
  alive = true;
  child.emit('spawn');
  expect(alive).toBe(false);
  expect(child.postMessage).not.toHaveBeenCalled();
  expect(() => child.emit('exit', 0)).not.toThrow();
});

it('cancelar depois de o processo nascer o mata na hora', async () => {
  const abort = new AbortController();
  const failed = new WebRtcEchoCanceller('echo-worker.js').cancel({} as EchoInput, () => {}, abort.signal);
  children[0]!.emit('spawn');
  expect(children[0]!.postMessage).toHaveBeenCalledTimes(1);
  abort.abort(new Error('cancelado'));
  await expect(failed).rejects.toThrow('cancelado');
  expect(children[0]!.kill).toHaveBeenCalledTimes(1);
});

it('com o sinal já cancelado, nenhum processo é aberto', () => {
  expect(() => new WebRtcEchoCanceller('echo-worker.js').cancel({} as EchoInput, () => {}, AbortSignal.abort(new Error('cancelado')))).toThrow('cancelado');
  expect(fork).not.toHaveBeenCalled();
});

it('um erro fatal antes de o processo nascer também não o deixa vivo', async () => {
  const signal = new AbortController().signal;
  const failed = new WebRtcEchoCanceller('echo-worker.js').cancel({} as EchoInput, () => {}, signal);
  children[0]!.emit('error', 'FatalError', 'v8', '{}');
  await expect(failed).rejects.toThrow('erro fatal no processo');
  children[0]!.emit('spawn');
  expect(children[0]!.kill).toHaveBeenCalledTimes(1);
  expect(children[0]!.postMessage).not.toHaveBeenCalled();
});
