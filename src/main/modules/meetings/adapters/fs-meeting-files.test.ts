import type { FileHandle } from 'node:fs/promises';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, expect, it, vi } from 'vitest';
import type { MeetingMeta } from '../domain/meeting';
import { FsMeetingFiles } from './fs-meeting-files';

const open = vi.hoisted(() => vi.fn());
const disk = vi.hoisted(() => ({ full: false, locked: false }));
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>();
  return {
    ...real,
    mkdir: vi.fn(),
    open,
    // Com o disco cheio, abrir para escrever já esvaziou o arquivo.
    writeFile: async (path: string, text: string) => {
      await real.writeFile(path, disk.full ? '' : text);
      if (disk.full) throw new Error('disco cheio');
    },
    rename: async (from: string, to: string) => {
      if (disk.locked) throw new Error('arquivo em uso');
      await real.rename(from, to);
    },
  };
});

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

it('a descarga e o fechamento falham juntos: o erro é o da descarga, que é a causa', async () => {
  const track = await new FsMeetingFiles().openTrack('mic.wav');
  handle.sync.mockRejectedValue(new Error('disco cheio'));
  handle.close.mockRejectedValue(new Error('não fechou'));
  await expect(track.close()).rejects.toThrow('disco cheio');
  expect(handle.close).toHaveBeenCalledOnce();
});

it('a ficha que não coube no disco deixa a anterior inteira, e a presa por outro programa é gravada', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lintel-ficha-'));
  const files = new FsMeetingFiles();
  const meta: MeetingMeta = {
    id: 'a', mode: 'online', headphones: true, micLabel: '', startedAt: '2026-12-17T14:30:00.000Z', endedAt: null, durationSec: 0, interrupted: false,
  };
  const ended = { ...meta, endedAt: '2026-12-17T15:30:00.000Z', durationSec: 3600 };
  try {
    await files.writeMeta(dir, meta);
    disk.full = true;
    await expect(files.writeMeta(dir, ended)).rejects.toThrow('disco cheio');
    disk.full = false;
    expect(await files.readMeta(dir)).toEqual(meta);
    disk.locked = true;
    await files.writeMeta(dir, ended);
    expect(await files.readMeta(dir)).toEqual(ended);
    expect(readdirSync(dir)).toEqual(['meta.yaml']);
  } finally {
    Object.assign(disk, { full: false, locked: false });
    rmSync(dir, { recursive: true, force: true });
  }
});
