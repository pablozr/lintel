import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Track } from '../../../../shared/contracts';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import type { ActiveRecording, MeetingsDeps, TrackWriter } from '../ports';
import { appendAudioChunk } from './append-audio-chunk';

/** Os arquivos são de verdade, e só a escrita no disco falha: a tela avisa e continua mandando pedaços. */
let dir: string;
let deps: MeetingsDeps;
let writers: Record<Track, TrackWriter>;
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-lacuna-'));
  const files = new FsMeetingFiles();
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
