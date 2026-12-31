import { EventEmitter } from 'node:events';
import { beforeEach, expect, it, vi } from 'vitest';
import type { LiveJob } from './live-job';
import { TinyAsrLiveTranscriber } from './tinyasr-live-transcriber';

const { fork } = vi.hoisted(() => ({ fork: vi.fn() }));
vi.mock('electron', () => ({ utilityProcess: { fork } }));

class Child extends EventEmitter {
  pid = undefined;
  jobs: LiveJob[] = [];
  postMessage = (job: LiveJob) => void this.jobs.push(job);
  kill = vi.fn(() => true);
}

let child: Child;
beforeEach(() => void fork.mockImplementation(() => (child = new Child())));

const pcm = (seconds: number) => new Int16Array(seconds * 16_000);
function open() {
  const listener = { heard: vi.fn(), failed: vi.fn() };
  return { listener, session: new TinyAsrLiveTranscriber('live-worker.js', 'modelos').open(['mic', 'sistema'], listener) };
}

it('guarda os pedaços até o processo nascer e os entrega depois do open, na ordem', () => {
  const { session } = open();
  session.push('mic', pcm(1));
  session.push('sistema', pcm(2));
  expect(child.jobs).toEqual([]);
  child.emit('spawn');
  session.push('mic', pcm(3));
  expect(child.jobs.map((j) => (j.type === 'audio' ? `${j.track} ${j.pcm.length / 16_000}` : j.type))).toEqual(['open', 'mic 1', 'sistema 2', 'mic 3']);
});

it('o atraso é o da trilha mais atrasada, e cai com cada resposta', () => {
  const { session, listener } = open();
  child.emit('spawn');
  session.push('mic', pcm(4));
  session.push('sistema', pcm(3));
  expect(session.behindMs()).toBe(4000);
  child.emit('message', { type: 'heard', track: 'mic', samples: 4 * 16_000, events: [] });
  expect(session.behindMs()).toBe(3000);
  expect(listener.heard).toHaveBeenCalledOnce();
});

it('fechar antes de o processo nascer o mata assim que nasce, sem mandar áudio', () => {
  const { session, listener } = open();
  session.push('mic', pcm(1));
  session.close();
  child.emit('spawn');
  expect(child.kill).toHaveBeenCalledOnce();
  expect(child.jobs).toEqual([]);
  child.emit('exit', 0);
  expect(listener.failed).not.toHaveBeenCalled();
});

it('fechada, não ouve a resposta que estava a caminho nem recebe pedaço', () => {
  const { session, listener } = open();
  child.emit('spawn');
  session.close();
  session.push('mic', pcm(1));
  child.emit('message', { type: 'heard', track: 'mic', samples: 16_000, events: [] });
  expect(listener.heard).not.toHaveBeenCalled();
  expect(child.jobs).toHaveLength(1);
});

it('um erro fatal do V8 no processo avisa uma vez só e não derruba o main', () => {
  const { listener } = open();
  child.emit('spawn');
  // O Electron emite `error` antes do `exit`, e um `error` sem quem ouça vira exceção no main.
  expect(() => child.emit('error', 'FatalError', 'v8', '{}')).not.toThrow();
  child.emit('exit', 134);
  expect(listener.failed).toHaveBeenCalledOnce();
});
