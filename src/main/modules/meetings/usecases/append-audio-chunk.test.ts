import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '../../../../shared/contracts';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import type { ActiveRecording, MeetingsDeps, TrackWriter } from '../ports';
import { appendAudioChunk } from './append-audio-chunk';

/** Os arquivos são de verdade, e só a escrita no disco falha: a tela avisa e continua mandando pedaços. */
let dir: string;
let deps: MeetingsDeps;
let files: FsMeetingFiles;
let writers: Record<Track, TrackWriter>;
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-lacuna-'));
  files = new FsMeetingFiles();
  writers = { mic: await files.openTrack(join(dir, 'mic.wav')), sistema: await files.openTrack(join(dir, 'sistema.wav')) };
  const recording = { dir, writers, capture: [], leak: { listening: false, found: false }, captions: null, live: null } as unknown as ActiveRecording;
  deps = { files, recordings: new Map([['r', recording]]) } as unknown as MeetingsDeps;
});
afterEach(async () => {
  await Promise.all(Object.values(writers).map((w) => w.close().catch(() => undefined)));
  rmSync(dir, { recursive: true, force: true });
});

const send = (i: number) =>
  appendAudioChunk(deps, { meetingId: 'r', sampleIndex: i * 4, perfNow: i, mic: new Int16Array(4).fill(i + 1).buffer, sistema: new Int16Array(4).fill(i + 1).buffer });
/** O disco recusa as escritas da trilha até a função devolvida ser chamada. */
const refuse = (track: Track) => {
  const { handle } = writers[track] as unknown as { handle: { write: unknown } };
  const write = handle.write;
  handle.write = async () => {
    throw new Error(`EIO: ${track}`);
  };
  return () => void (handle.write = write);
};
const samples = (track: Track) => {
  const bytes = readFileSync(join(dir, `${track}.wav`)).subarray(44);
  return Array.from({ length: bytes.length / 8 }, (_, i) => bytes.readInt16LE(i * 8));
};

it.each<[Track, Record<Track, number[]>]>([
  ['mic', { mic: [1, 0, 3], sistema: [1, 2, 3] }],
  ['sistema', { mic: [1, 2, 3], sistema: [1, 0, 3] }],
])('o pedaço que %s perde não adianta a trilha, nem tira o da outra', async (track, expected) => {
  await send(0);
  const back = refuse(track);
  await expect(send(1)).rejects.toThrow(`EIO: ${track}`);
  back();
  await send(2);
  expect({ mic: samples('mic'), sistema: samples('sistema') }).toEqual(expected);
});

describe('disco quase cheio, com o espaço dividido entre as trilhas', () => {
  const SECOND = 32_000;
  /** Quanto as duas trilhas juntas ainda podem crescer, e quanto elas já mandaram ao disco. */
  let room: number;
  let sent: number;
  beforeEach(() => {
    room = Infinity;
    sent = 0;
    for (const writer of Object.values(writers)) {
      const { handle } = writer as unknown as { handle: { write: (...a: unknown[]) => Promise<{ bytesWritten: number }>; truncate: (n: number) => Promise<void> } };
      const write = handle.write.bind(handle);
      const truncate = handle.truncate.bind(handle);
      let size = 44;
      handle.write = async (data, from, length, at) => {
        const fits = Math.max(0, Math.min(length as number, size + room - (at as number)));
        if (!fits) return { bytesWritten: 0 };
        const grows = Math.max(0, (at as number) + fits - size);
        size += grows;
        room -= grows;
        sent += fits;
        return write(data, from, fits, at);
      };
      handle.truncate = async (n) => {
        room += size - n;
        size = n;
        await truncate(n);
      };
    }
  });
  const second = (i: number) => {
    const sound = () => new Int16Array(SECOND / 2).fill(i + 1).buffer;
    return appendAudioChunk(deps, { meetingId: 'r', sampleIndex: (i * SECOND) / 2, perfNow: i, mic: sound(), sistema: sound() });
  };
  /** Os segundos `1..n` se perdem, e abre espaço para `free` bytes. */
  const gap = async (n: number, free: number) => {
    await second(0);
    room = 0;
    for (let i = 1; i <= n; i++) await second(i).catch(() => undefined);
    room = free;
    sent = 0;
  };
  /** O som de cada segundo da trilha, sem o silêncio. */
  const heard = (track: Track) => {
    const bytes = readFileSync(join(dir, `${track}.wav`)).subarray(44);
    return Array.from({ length: bytes.length / SECOND }, (_, i) => bytes.readInt16LE(i * SECOND)).filter(Boolean);
  };

  it.each([
    ['a consulta mostra o espaço', () => room],
    ['a consulta não vê a cota', () => 1e12],
    ['a consulta falha', () => null],
  ])('cabem os pedaços e não a lacuna: nenhum se perde em nenhuma trilha (%s)', async (_case, free) => {
    vi.spyOn(files, 'freeBytes').mockImplementation(async () => free());
    await gap(10, 300_000);
    for (const i of [11, 12, 13]) await second(i);
    expect({ mic: heard('mic'), sistema: heard('sistema') }).toEqual({ mic: [1, 12, 13, 14], sistema: [1, 12, 13, 14] });
  });

  it('a lacuna que cabe justo não toma o lugar do pedaço da outra trilha', async () => {
    vi.spyOn(files, 'freeBytes').mockImplementation(async () => room);
    await gap(10, 11 * SECOND);
    await second(11);
    expect({ mic: heard('mic'), sistema: heard('sistema') }).toEqual({ mic: [1, 12], sistema: [1, 12] });
  });

  it('a lacuna que não cabe não é escrita a cada pedaço, e entra quando o espaço volta', async () => {
    vi.spyOn(files, 'freeBytes').mockImplementation(async () => room);
    await gap(60, 2_500_000);
    for (let i = 61; i < 81; i++) await second(i);
    // Os pedaços e os cabeçalhos, sem silêncio.
    expect(sent).toBe(20 * 2 * (SECOND + 44));
    room = 1e9;
    await second(81);
    expect([writers.mic.dataBytes, writers.sistema.dataBytes]).toEqual([82 * SECOND, 82 * SECOND]);
  });
});
