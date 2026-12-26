import { join } from 'node:path';
import { assertMeetingId, meetingFiles, MEETINGS_FOLDER } from '../domain/meeting';
import { byteRange, DUCK_PAD_SAMPLES, FRAME_SAMPLES, mixTracks, sampleSpan, splitRange, wavSlice, type ByteRange } from '../domain/playback';
import { WAV_HEADER_BYTES } from '../domain/wav';
import type { MeetingsDeps } from '../ports';

export interface MeetingAudio {
  /** O tamanho do WAV inteiro, com o cabeçalho. */
  total: number;
  /** O intervalo servido, ou null se o pedido cai fora do arquivo. */
  range: ByteRange | null;
  /** Os bytes do intervalo, em ordem. Cada pedaço só é lido e misturado quando pedido. */
  pieces: AsyncGenerator<Uint8Array<ArrayBuffer>, void>;
}

/**
 * O WAV, inteiro ou em parte, para ouvir a reunião: o microfone (sem o eco, se a passada final já o tirou)
 * somado ao sistema com ducking, montado na hora a partir das trilhas separadas (ADR-0015).
 * `rangeHeader` é o cabeçalho `Range` do player, que pula com ele.
 */
export async function readMeetingAudio(
  deps: MeetingsDeps,
  projectId: string,
  meetingId: string,
  rangeHeader: string | null,
): Promise<MeetingAudio> {
  const { paths, samples } = await meetingTracks(deps, projectId, meetingId);
  const total = WAV_HEADER_BYTES + samples * 2;
  const range = byteRange(rangeHeader, total);
  return { total, range, pieces: mixedPieces(deps, paths, samples, range) };
}

async function* mixedPieces(deps: MeetingsDeps, paths: string[], samples: number, range: ByteRange | null): AsyncGenerator<Uint8Array<ArrayBuffer>, void> {
  if (!range) return;
  for (const piece of splitRange(range)) {
    const { from, count } = sampleSpan(piece);
    // O cabeçalho dispensa áudio. Uma trilha só já é o PCM final, sem folga nem mistura.
    if (count === 0 || paths.length === 1) {
      const pcm = count === 0 ? new Int16Array() : await deps.files.readSamples(paths[0]!, count, from);
      yield wavSlice(piece, samples * 2, pcm, from);
      continue;
    }
    // Lê uma folga em volta, a partir de um quadro inteiro: o ducking do pedaço sai igual ao do arquivo.
    const readFrom = Math.max(0, Math.floor((from - DUCK_PAD_SAMPLES) / FRAME_SAMPLES) * FRAME_SAMPLES);
    const readCount = from + count + DUCK_PAD_SAMPLES - readFrom;
    const tracks = await Promise.all(paths.map((path) => deps.files.readSamples(path, readCount, readFrom)));
    const mixed = mixTracks(tracks, readCount).subarray(from - readFrom, from - readFrom + count);
    yield wavSlice(piece, samples * 2, mixed, from);
  }
}

/** As trilhas que tocam (o microfone sem eco no lugar do original, se houver) e o tamanho da mais longa. */
export async function meetingTracks(
  deps: MeetingsDeps,
  projectId: string,
  meetingId: string,
): Promise<{ paths: string[]; samples: number }> {
  assertMeetingId(meetingId);
  const dir = join(deps.projectDir(projectId), MEETINGS_FOLDER, meetingId);
  const echoFree = join(dir, meetingFiles.micWithoutEcho);
  const candidates = [(await deps.files.exists(echoFree)) ? echoFree : join(dir, meetingFiles.track('mic')), join(dir, meetingFiles.track('sistema'))];
  const lengths = await Promise.all(candidates.map((path) => deps.files.trackSamples(path)));
  if (lengths[0] === null) throw new Error(`Reunião sem áudio: ${meetingId}`);
  return { paths: candidates.filter((_, i) => lengths[i] !== null), samples: Math.max(...lengths.map((n) => n ?? 0)) };
}
