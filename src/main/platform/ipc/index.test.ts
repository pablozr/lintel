import { describe, expect, it, vi } from 'vitest';
import { AppWindows, type AppContents } from '.';

function contents() {
  let destroy = () => {};
  let destroyed = false;
  return {
    isDestroyed: () => destroyed,
    send: vi.fn(),
    once: (_event: 'destroyed', listener: () => void) => (destroy = listener),
    close: () => {
      destroyed = true;
      destroy();
    },
  } satisfies AppContents & { close(): void };
}

describe('AppWindows', () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const registry = { handle: (channel: string, listener: (event: unknown) => unknown) => void handlers.set(channel, listener) };

  it('só atende quem está na lista, e deixa de atender a janela destruída', () => {
    const windows = new AppWindows();
    const window = contents();
    const stranger = contents();
    const listener = vi.fn((_event: unknown, value: unknown) => value);
    windows.guard(registry).handle('canal', listener);
    const call = (sender: unknown) => handlers.get('canal')!({ sender }, 'x');

    expect(() => call(window)).toThrow('Chamada recusada.');
    windows.add(window);
    expect(call(window)).toBe('x');
    expect(() => call(stranger)).toThrow('Chamada recusada.');
    window.close();
    expect(() => call(window)).toThrow('Chamada recusada.');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('só manda avisos às janelas do app que ainda existem', () => {
    const windows = new AppWindows();
    const open = contents();
    const closed = contents();
    const stranger = contents();
    windows.add(open);
    windows.add(closed);
    closed.close();
    windows.send('aviso', 1);
    expect(open.send).toHaveBeenCalledWith('aviso', 1);
    expect(closed.send).not.toHaveBeenCalled();
    expect(stranger.send).not.toHaveBeenCalled();
  });
});
