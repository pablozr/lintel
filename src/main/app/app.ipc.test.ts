import { describe, expect, it, vi } from 'vitest';
import { appChannels } from '../../shared/contracts';
import type { IpcRegistry } from '../platform/ipc';
import { registerAppIpc } from './app.ipc';

function fakeIpc() {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcRegistry = { handle: (channel, listener) => void handlers.set(channel, listener) };
  return { ipc, invoke: (channel: string, ...args: unknown[]) => handlers.get(channel)?.({}, ...args) };
}

describe('registerAppIpc', () => {
  it('responde app:version com a versão do app', () => {
    const { ipc, invoke } = fakeIpc();
    registerAppIpc(ipc, { getVersion: () => '1.2.3', prerequisites: async () => ({ git: null }), setUnsaved: () => undefined });
    expect(invoke(appChannels.version)).toBe('1.2.3');
  });

  it('app:unsaved só aceita verdadeiro ou falso', () => {
    const { ipc, invoke } = fakeIpc();
    const setUnsaved = vi.fn();
    registerAppIpc(ipc, { getVersion: () => '', prerequisites: async () => ({ git: null }), setUnsaved });
    invoke(appChannels.setUnsaved, true);
    invoke(appChannels.setUnsaved, false);
    for (const wrong of ['sim', 1, null, undefined, {}]) expect(() => invoke(appChannels.setUnsaved, wrong)).toThrow();
    expect(setUnsaved.mock.calls).toEqual([[true], [false]]);
  });
});
