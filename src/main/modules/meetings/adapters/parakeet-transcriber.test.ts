import { EventEmitter } from 'node:events';
import { beforeEach, expect, it, vi } from 'vitest';
import { ParakeetTranscriber } from './parakeet-transcriber';
import { WhisperTranscriber } from './whisper-transcriber';
import type { ParakeetJob } from './parakeet-worker';

const fork = vi.hoisted(() => vi.fn());
vi.mock('electron', () => ({ utilityProcess: { fork } }));

class Child extends EventEmitter {
  postMessage = vi.fn<(job: ParakeetJob) => void>();
  kill = vi.fn(() => this.emit('exit', 0));
}

const adapter = new ParakeetTranscriber(new WhisperTranscriber('bin', 'models'), 'worker', 'models');
const options = { model: 'parakeet', threads: 2, vocabulary: ['Lintel'] };
const window = { startMs: 500, endMs: 2000 };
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

it('reaproveita o processo entre trilhas, repete só a janela da queda e fecha ao terminar', async () => {
  const signal = new AbortController().signal;
  const session = adapter.openSession(options, signal)!;
  const mic = session.transcribe('mic', window, [window]);
  await Promise.resolve();
  const first = children[0]!;
  first.emit('message', { done: { words: [] } });
  await mic;
  const system = session.transcribe('sistema', window, []);
  expect(first.postMessage.mock.calls.map(([job]) => job.wavPath)).toEqual(['mic', 'sistema']);
  first.emit('exit', 1);
  await Promise.resolve();
  await Promise.resolve();
  const second = children[1]!;
  expect(second.postMessage).toHaveBeenCalledExactlyOnceWith(first.postMessage.mock.calls[1]![0]);
  expect(second.postMessage.mock.calls[0]![0]).toMatchObject({ threads: 2, vocabulary: ['Lintel'] });
  second.emit('message', { done: { words: [] } });
  await system;
  await session.close();
  expect(second.kill).toHaveBeenCalledOnce();
  expect(adapter.openSession({ ...options, model: 'small' }, signal)).toBeUndefined();
});

it('para depois de três quedas na mesma janela', async () => {
  const session = adapter.openSession(options, new AbortController().signal)!;
  const pending = session.transcribe('mic', window, []);
  for (let i = 0; i < 3; i++) {
    await Promise.resolve();
    children[i]!.emit('exit', 1);
  }
  await expect(pending).rejects.toThrow('parou no meio');
  expect(fork).toHaveBeenCalledTimes(3);
  await session.close();
});

it('cancela durante a janela sem reiniciar o processo', async () => {
  const controller = new AbortController();
  const session = adapter.openSession(options, controller.signal)!;
  const pending = session.transcribe('mic', window, []);
  await Promise.resolve();
  controller.abort(new Error('pausa'));
  await expect(pending).rejects.toThrow('pausa');
  await session.close();
  expect(children[0]!.kill).toHaveBeenCalledOnce();
  expect(fork).toHaveBeenCalledOnce();
});

it('aborta entre janelas e a próxima reunião abre outro processo', async () => {
  const controller = new AbortController();
  const session = adapter.openSession(options, controller.signal)!;
  const pending = session.transcribe('mic', window, []);
  await Promise.resolve();
  children[0]!.emit('message', { done: { words: [] } });
  await pending;
  controller.abort();
  expect(children[0]!.kill).toHaveBeenCalledOnce();
  await session.close();

  const next = adapter.openSession({ ...options, vocabulary: [] }, new AbortController().signal)!;
  const other = next.transcribe('mic', window, []);
  await Promise.resolve();
  expect(children[1]!.postMessage.mock.calls[0]![0].vocabulary).toEqual([]);
  children[1]!.emit('message', { done: { words: [] } });
  await other;
  await next.close();
});

it('um erro comunicado pelo worker encerra a chamada avulsa sem tentar de novo', async () => {
  const pending = adapter.transcribe('mic', window, options, new AbortController().signal);
  await Promise.resolve();
  children[0]!.emit('message', { error: 'arquivo inválido' });
  await expect(pending).rejects.toThrow('arquivo inválido');
  expect(children[0]!.kill).toHaveBeenCalledOnce();
  expect(fork).toHaveBeenCalledOnce();
});
