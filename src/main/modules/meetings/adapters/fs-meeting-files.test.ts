import type { FileHandle } from 'node:fs/promises';
import { beforeEach, expect, it, vi } from 'vitest';
import { FsMeetingFiles } from './fs-meeting-files';

const open = vi.hoisted(() => vi.fn());
vi.mock('node:fs/promises', async (original) => ({ ...(await original<typeof import('node:fs/promises')>()), mkdir: vi.fn(), open }));

const handle = { write: vi.fn(), sync: vi.fn(), close: vi.fn() };
beforeEach(() => {
  for (const fn of Object.values(handle)) fn.mockReset().mockResolvedValue(undefined);
  open.mockReset().mockResolvedValue(handle as unknown as FileHandle);
});

it('a trilha que abre mas não aceita o cabeçalho é fechada, e o erro é o da escrita', async () => {
  handle.write.mockRejectedValue(new Error('disco cheio'));
  handle.close.mockRejectedValue(new Error('não fechou'));
  await expect(new FsMeetingFiles().openTrack('mic.wav')).rejects.toThrow('disco cheio');
  expect(handle.close).toHaveBeenCalledOnce();
});

it('a trilha é fechada mesmo se o disco recusar a descarga final', async () => {
  const track = await new FsMeetingFiles().openTrack('mic.wav');
  handle.sync.mockRejectedValue(new Error('disco cheio'));
  await expect(track.close()).rejects.toThrow('disco cheio');
  expect(handle.close).toHaveBeenCalledOnce();
});
