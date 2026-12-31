/// <reference lib="dom" />
import { Injector, runInInjectionContext } from '@angular/core';
import { afterEach, expect, it, vi } from 'vitest';
import { LINTEL_API } from '../core/api';
import { Recorder } from './recorder';

afterEach(() => vi.unstubAllGlobals());

function recorder(getUserMedia: () => Promise<unknown>) {
  const stop = vi.fn();
  const getDisplayMedia = async () => ({
    getAudioTracks: () => [{ stop }],
    getVideoTracks: () => [],
    getTracks: () => [{ stop }],
  });
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia, getUserMedia } });
  const injector = Injector.create({ providers: [{ provide: LINTEL_API, useValue: {} }] });
  return { rec: runInInjectionContext(injector, () => new Recorder()), stop };
}

it('solta o áudio do sistema se o microfone for negado', async () => {
  const { rec, stop } = recorder(async () => { throw new DOMException('', 'NotAllowedError'); });
  await rec.open(null, 'online');
  expect(rec.state()).toBe('fechado');
  expect(rec.error()).toContain('negado');
  expect(stop).toHaveBeenCalledOnce();
});

it('a falha ao abrir fica marcada até a pessoa cancelar', async () => {
  const { rec } = recorder(async () => { throw new DOMException('', 'OverconstrainedError'); });
  await rec.open('sumiu', 'presencial');
  expect(rec.openFailed()).toBe(true);
  await rec.close();
  expect(rec.openFailed()).toBe(false);
  expect(rec.error()).toBeNull();
});

it('tentar de novo apaga a falha anterior enquanto espera a permissão', async () => {
  const answers = [Promise.reject(new DOMException('', 'NotAllowedError')), new Promise(() => {})];
  const { rec } = recorder(() => answers.shift()!);
  await rec.open(null, 'presencial');
  void rec.open(null, 'presencial');
  await vi.waitFor(() => expect(rec.state()).toBe('preparando'));
  expect(rec.openFailed()).toBe(false);
  expect(rec.error()).toBeNull();
});

it('solta a trilha que chega depois de cancelar a preparação', async () => {
  let allow!: (value: unknown) => void;
  const pending = new Promise((resolve) => (allow = resolve));
  const request = vi.fn(() => pending);
  const { rec, stop } = recorder(request);
  const opening = rec.open(null, 'online');
  await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
  await rec.close();
  const mic = vi.fn();
  allow({ getTracks: () => [{ stop: mic }] });
  await opening;
  expect(rec.state()).toBe('fechado');
  expect(rec.error()).toBeNull();
  expect(mic).toHaveBeenCalledOnce();
  expect(stop).toHaveBeenCalledOnce();
});

it('fecha o contexto e as duas trilhas se o worklet não carregar', async () => {
  const mic = vi.fn();
  const close = vi.fn();
  vi.stubGlobal('AudioContext', class {
    close = close;
    audioWorklet = { addModule: async () => { throw new Error('sem worklet'); } };
  });
  const { rec, stop } = recorder(async () => ({ getTracks: () => [{ stop: mic }] }));
  await rec.open(null, 'hibrida');
  expect(rec.error()).toContain('sem worklet');
  expect(close).toHaveBeenCalledOnce();
  expect(mic).toHaveBeenCalledOnce();
  expect(stop).toHaveBeenCalledOnce();
});

it('avisa quem acompanha e quem espera o fim, mesmo sem o painel na tela', async () => {
  const injector = Injector.create({
    providers: [{ provide: LINTEL_API, useValue: { meetings: { stop: async () => ({}) } } }],
  });
  const rec = runInInjectionContext(injector, () => new Recorder());
  const change = vi.fn();
  const ended = vi.fn();
  rec.onChange(change);
  const off = rec.onStopped(ended);
  rec['node'] = { port: { postMessage: () => rec['stopped']?.(0), close: () => {} } } as unknown as AudioWorkletNode;
  rec.meeting.set({ id: 'm' } as never);
  rec.projectId.set('p1');
  rec.state.set('gravando');
  rec.addNote('nota');
  expect(change).toHaveBeenCalledTimes(1);
  await rec.stop();
  expect(change).toHaveBeenCalledTimes(3);
  expect(ended).toHaveBeenCalledExactlyOnceWith('p1');
  off();
});

it('avisa quem acompanha quando o disco falha, antes do fim', async () => {
  const fail = async () => { throw new Error('disco cheio'); };
  const injector = Injector.create({
    providers: [{ provide: LINTEL_API, useValue: { meetings: { chunk: fail, stop: fail } } }],
  });
  const rec = runInInjectionContext(injector, () => new Recorder());
  const seen: [string, string | null][] = [];
  rec['node'] = { port: { postMessage: () => rec['stopped']?.(0), close: () => {} } } as unknown as AudioWorkletNode;
  rec.meeting.set({ id: 'm' } as never);
  rec.projectId.set('p1');
  rec.state.set('gravando');
  rec.onChange(() => seen.push([rec.state(), rec.error()]));
  rec['onWorklet']({ type: 'pedaco' });
  await vi.waitFor(() => expect(seen).toEqual([['gravando', expect.stringContaining('disco cheio')]]));
  await rec.stop();
  expect(seen.at(-2)).toEqual(['parando', 'disco cheio']);
  expect(seen.at(-1)![0]).toBe('fechado');
});

it('parar pela mini e pela principal ao mesmo tempo grava uma vez só', async () => {
  const stop = vi.fn(async () => ({}));
  const injector = Injector.create({ providers: [{ provide: LINTEL_API, useValue: { meetings: { stop } } }] });
  const rec = runInInjectionContext(injector, () => new Recorder());
  const ended = vi.fn();
  rec.onStopped(ended);
  rec['node'] = { port: { postMessage: () => queueMicrotask(() => rec['stopped']?.(0)), close: () => {} } } as unknown as AudioWorkletNode;
  rec.meeting.set({ id: 'm' } as never);
  rec.projectId.set('p1');
  rec.state.set('gravando');
  await Promise.all([rec.stop(), rec.stop()]);
  expect(stop).toHaveBeenCalledOnce();
  expect(ended).toHaveBeenCalledOnce();
});

it('clique duplo em gravar começa uma gravação só', async () => {
  const start = vi.fn(async () => ({ id: 'm' }));
  const injector = Injector.create({ providers: [{ provide: LINTEL_API, useValue: { meetings: { start } } }] });
  const rec = runInInjectionContext(injector, () => new Recorder());
  rec['node'] = { port: { postMessage: () => {}, close: () => {} } } as unknown as AudioWorkletNode;
  rec.state.set('pronto');
  await Promise.all([rec.start('p1', 'online', false, ''), rec.start('p1', 'online', false, '')]);
  expect(start).toHaveBeenCalledOnce();
  expect(rec.state()).toBe('gravando');
});

it('se o main recusa a gravação, a preparação volta a aceitar o clique', async () => {
  const start = vi.fn(async () => { throw new Error('disco cheio'); });
  const injector = Injector.create({ providers: [{ provide: LINTEL_API, useValue: { meetings: { start } } }] });
  const rec = runInInjectionContext(injector, () => new Recorder());
  rec['node'] = { port: { postMessage: () => {}, close: () => {} } } as unknown as AudioWorkletNode;
  rec.state.set('pronto');
  await rec.start('p1', 'online', false, '');
  expect(rec.error()).toContain('disco cheio');
  expect(rec.state()).toBe('pronto');
});

it.each([
  ['cancelar', (rec: Recorder) => rec.close()],
  ['trocar de microfone', (rec: Recorder) => rec.open('outro', 'online')],
])('%s enquanto a gravação está começando não solta o áudio dela', async (_, act) => {
  let answer!: (meeting: unknown) => void;
  const start = () => new Promise((resolve) => (answer = resolve));
  const injector = Injector.create({ providers: [{ provide: LINTEL_API, useValue: { meetings: { start } } }] });
  const rec = runInInjectionContext(injector, () => new Recorder());
  const node = { port: { postMessage: vi.fn(), close: vi.fn() } };
  rec['node'] = node as unknown as AudioWorkletNode;
  rec.state.set('pronto');
  const starting = rec.start('p1', 'online', false, '');
  await act(rec);
  answer({ id: 'm' });
  await starting;
  expect(node.port.close).not.toHaveBeenCalled();
  expect(node.port.postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'gravar' });
  expect(rec.state()).toBe('gravando');
});

it('sair da tela enquanto a gravação começa solta o microfone se o main recusar', async () => {
  let refuse!: (error: Error) => void;
  const start = () => new Promise((_, reject) => (refuse = reject));
  const injector = Injector.create({ providers: [{ provide: LINTEL_API, useValue: { meetings: { start } } }] });
  const rec = runInInjectionContext(injector, () => new Recorder());
  const mic = vi.fn();
  const open = () => {
    rec['node'] = { port: { postMessage: () => {}, close: () => {} } } as unknown as AudioWorkletNode;
    rec['streams'] = [{ getTracks: () => [{ stop: mic }] }] as unknown as MediaStream[];
    rec.state.set('pronto');
  };
  open();
  const starting = rec.start('p1', 'online', false, '');
  await rec.close();
  expect(mic).not.toHaveBeenCalled();
  refuse(new Error('disco cheio'));
  await starting;
  expect(mic).toHaveBeenCalledOnce();
  expect(rec.state()).toBe('fechado');
  expect(rec.error()).toContain('disco cheio');

  // O pedido de fechar não vale para a tentativa seguinte.
  open();
  const again = rec.start('p1', 'online', false, '');
  refuse(new Error('disco cheio'));
  await again;
  expect(rec.state()).toBe('pronto');
  expect(mic).toHaveBeenCalledOnce();
});

it('trocar de modo várias vezes seguidas deixa só a última captura aberta', async () => {
  const mics: ReturnType<typeof vi.fn>[] = [];
  vi.stubGlobal('AudioContext', class {
    state = 'running';
    destination = {};
    close = async () => {};
    audioWorklet = { addModule: async () => {} };
    createMediaStreamSource = () => ({ connect: () => {} });
  });
  vi.stubGlobal('AudioWorkletNode', class { port = { close: () => {} }; connect = () => {}; });
  vi.stubGlobal('ConstantSourceNode', class { connect = () => {}; start = () => {}; });
  const { rec } = recorder(async () => {
    const stop = vi.fn();
    mics.push(stop);
    return { getTracks: () => [{ stop }] };
  });
  await Promise.all([rec.open(null, 'online'), rec.open(null, 'presencial'), rec.open(null, 'online'), rec.open(null, 'presencial')]);
  expect(rec.state()).toBe('pronto');
  expect(mics.filter((stop) => !stop.mock.calls.length)).toHaveLength(1);
});
