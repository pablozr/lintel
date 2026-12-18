import { join } from 'node:path';
import { assertMeetingId, meetingFiles, MEETINGS_FOLDER } from '../domain/meeting';
import { byteRange, mixTracks, sampleSpan, wavSlice, type ByteRange } from '../domain/playback';
import { WAV_HEADER_BYTES } from '../domain/wav';
import type { MeetingsDeps } from '../ports';

export interface MeetingAudio {
  /** O tamanho do WAV inteiro, com o cabeçalho. */
  total: number;
  /** O pedaço servido, ou null se o pedido cai fora do arquivo. */
  range: ByteRange | null;
  bytes: Uint8Array;
}

/**
 * Um pedaço do WAV para ouvir a reunião: o microfone (sem o eco, se a passada final já o tirou)
 * somado ao sistema, montado na hora a partir das trilhas separadas (ADR-0015).
 * `rangeHeader` é o cabeçalho `Range` do player, que pede o áudio aos poucos e pula com ele.
 */
export async function readMeetingAudio(
  deps: MeetingsDeps,
  projectId: string,
  meetingId: string,
  rangeHeader: string | null,
): Promise<MeetingAudio> {
  assertMeetingId(meetingId);
  const dir = join(deps.projectDir(projectId), MEETINGS_FOLDER, meetingId);
  const echoFree = join(dir, meetingFiles.micWithoutEcho);
  const paths = [(await deps.files.exists(echoFree)) ? echoFree : join(dir, meetingFiles.track('mic')), join(dir, meetingFiles.track('sistema'))];
  const lengths = await Promise.all(paths.map((path) => deps.files.trackSamples(path)));
  if (lengths[0] === null) throw new Error(`Reunião sem áudio: ${meetingId}`);
  const samples = Math.max(...lengths.map((n) => n ?? 0));
  const total = WAV_HEADER_BYTES + samples * 2;
  const range = byteRange(rangeHeader, total);
  if (!range) return { total, range: null, bytes: new Uint8Array() };
  const { from, count } = sampleSpan(range);
  const tracks = await Promise.all(
    paths.filter((_, i) => lengths[i] !== null).map((path) => deps.files.readSamples(path, count, from)),
  );
  return { total, range, bytes: wavSlice(range, samples * 2, mixTracks(tracks, count), from) };
}
