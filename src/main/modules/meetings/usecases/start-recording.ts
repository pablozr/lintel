import { join } from 'node:path';
import type { MeetingSummary, StartRecordingInput, Track } from '../../../../shared/contracts';
import { meetingFiles, MEETINGS_FOLDER, toSummary, tracksFor, type MeetingMeta } from '../domain/meeting';
import type { MeetingsDeps, TrackWriter } from '../ports';
import { reserveMeetingFolder } from './reserve-meeting-folder';

/** Cria `reunioes/<id>/` com a ficha e as trilhas vazias. Os pedaços chegam depois, por `appendAudioChunk`. */
export async function startRecording(deps: MeetingsDeps, input: StartRecordingInput): Promise<MeetingSummary> {
  if (deps.recordings.size > 0) throw new Error('Já há uma gravação em andamento. Pare a atual antes de começar outra.');
  const projectDir = deps.projectDir(input.projectId);
  const meetingsDir = join(projectDir, MEETINGS_FOLDER);
  const start = deps.clock.now();
  const { id, dir } = await reserveMeetingFolder(deps, meetingsDir, start);
  const meta: MeetingMeta = {
    id,
    mode: input.mode,
    headphones: input.headphones,
    micLabel: input.micLabel,
    startedAt: start.toISOString(),
    endedAt: null,
    durationSec: 0,
    interrupted: false,
  };
  const tracks = tracksFor(input.mode);
  const writers: Partial<Record<Track, TrackWriter>> = {};
  for (const track of tracks) writers[track] = await deps.files.openTrack(join(dir, meetingFiles.track(track)));
  // Sem `endedAt`: se o app cair, é assim que a reabertura sabe que precisa recuperar.
  await deps.files.writeMeta(dir, meta);
  const leak = { listening: input.headphones && tracks.includes('sistema'), found: false, mic: [], system: [], samples: 0 };
  // O rascunho ao vivo só liga se o benchmark disse que a máquina aguenta junto com a chamada (ADR-0009).
  const live = deps.benchmark.get()?.live
    ? { startMs: 0, levels: [], busy: false, lines: [], controller: new AbortController() }
    : null;
  deps.recordings.set(id, { projectDir, dir, meta, writers, capture: [], leak, live });
  deps.prewarmPhysicalCores?.();
  return toSummary(meta, tracks);
}
