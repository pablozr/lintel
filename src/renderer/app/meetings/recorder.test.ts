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
