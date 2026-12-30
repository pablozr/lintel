import { expect, it, vi } from 'vitest';

const exposed = vi.fn();
vi.mock('electron', () => ({ contextBridge: { exposeInMainWorld: exposed }, ipcRenderer: {} }));

it('a mini só enxerga os canais que usa', async () => {
  await import('./mini-preload');
  const [[name, api]] = exposed.mock.calls as [[string, Record<string, object>]];
  expect(name).toBe('api');
  expect(Object.keys(api)).toEqual(['mini']);
  expect(Object.keys(api['mini']!).sort()).toEqual(['close', 'command', 'current', 'onState']);
});
