import { describe, expect, it } from 'vitest';
import { appChannels } from '../../shared/contracts';
import type { IpcRegistry } from '../platform/ipc';
import { registerAppIpc } from './app.ipc';

function fakeIpc() {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcRegistry = { handle: (channel, listener) => void handlers.set(channel, listener) };
  return { ipc, invoke: (channel: string) => handlers.get(channel)?.({}) };
}

describe('registerAppIpc', () => {
  it('responde app:version com a versão do app', () => {
    const { ipc, invoke } = fakeIpc();
    registerAppIpc(ipc, { getVersion: () => '1.2.3', prerequisites: async () => ({ git: null }) });
    expect(invoke(appChannels.version)).toBe('1.2.3');
  });
});
