import { expect, it, vi } from 'vitest';
import { miniChannels, type MiniState } from '../../shared/contracts';
import { registerMiniIpc } from './mini.ipc';

const state: MiniState = { elapsed: 4, mic: 0.2, sistema: 0, stopping: false, project: 'P', notes: 0, error: null };

function setup() {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const host = {
    isMain: (event: unknown) => event === 'principal',
    isMini: (event: unknown) => event === 'mini',
    open: vi.fn(),
    close: vi.fn(),
    showMain: vi.fn(),
    toMain: vi.fn(),
    toMini: vi.fn(),
  };
  registerMiniIpc({ handle: (channel, listener) => handlers.set(channel, listener) }, host);
  const call = (channel: string, from: 'principal' | 'mini', ...args: unknown[]) => handlers.get(channel)?.(from, ...args);
  return { host, call };
}

it('repassa o estado da principal à mini, guarda o último e marca o fim', () => {
  const { host, call } = setup();
  call(miniChannels.open, 'principal');
  expect(call(miniChannels.current, 'mini')).toBeUndefined();
  call(miniChannels.state, 'principal', { ...state, extra: 1 });
  expect(host.toMini).toHaveBeenLastCalledWith(miniChannels.state, state);
  expect(call(miniChannels.current, 'mini')).toEqual(state);
  call(miniChannels.state, 'principal', null);
  expect(call(miniChannels.current, 'mini')).toBeNull();
});

it('leva nota e parar à principal; mostrar e fechar ficam no main', () => {
  const { host, call } = setup();
  call(miniChannels.command, 'mini', { type: 'nota', text: 'oi' });
  call(miniChannels.command, 'mini', { type: 'parar' });
  expect(host.toMain.mock.calls).toEqual([
    [miniChannels.command, { type: 'nota', text: 'oi' }],
    [miniChannels.command, { type: 'parar' }],
  ]);
  call(miniChannels.command, 'mini', { type: 'mostrar' });
  call(miniChannels.close, 'mini');
  expect(host.showMain).toHaveBeenCalledOnce();
  expect(host.close).toHaveBeenCalledOnce();
  expect(host.toMain).toHaveBeenCalledTimes(2);
});

it('recusa a origem errada e a entrada inválida', () => {
  const { host, call } = setup();
  expect(() => call(miniChannels.open, 'mini')).toThrow('principal');
  expect(() => call(miniChannels.state, 'mini', state)).toThrow('principal');
  for (const channel of [miniChannels.command, miniChannels.current, miniChannels.close])
    expect(() => call(channel, 'principal', { type: 'parar' })).toThrow('mini');
  expect(() => call(miniChannels.state, 'principal', { ...state, elapsed: 'x' })).toThrow('elapsed');
  expect(() => call(miniChannels.command, 'mini', { type: 'nota', text: 3 })).toThrow('nota');
  expect(() => call(miniChannels.command, 'mini', { type: 'apagar' })).toThrow('desconhecido');
  expect(host.toMain).not.toHaveBeenCalled();
  expect(host.toMini).not.toHaveBeenCalled();
});
