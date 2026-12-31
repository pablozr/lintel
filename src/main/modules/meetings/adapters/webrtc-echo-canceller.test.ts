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
