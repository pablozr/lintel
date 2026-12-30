import { join } from 'node:path';
import type { MeetingSummary } from '../../../../shared/contracts';
import { assertMeetingId, MEETINGS_FOLDER, toSummary, type MeetingMeta } from '../domain/meeting';
import { transcriptFiles, transcriptStatus } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';

export async function readMeeting(deps: MeetingsDeps, projectId: string, meetingId: string): Promise<MeetingSummary> {
  assertMeetingId(meetingId);
  const projectDir = deps.projectDir(projectId);
  const dir = join(projectDir, MEETINGS_FOLDER, meetingId);
  const meta = await deps.files.readMeta(dir);
  if (meta?.id !== meetingId) throw new Error(`Reunião não encontrada: ${meetingId}`);
  return meetingSummary(deps, projectDir, dir, meta);
}

export async function meetingSummary(deps: MeetingsDeps, projectDir: string, dir: string, meta: MeetingMeta): Promise<MeetingSummary> {
  // Uma importada nunca passou pela fila: um job com este id é de uma gravação que existiu antes na pasta.
  const latestJob = meta.importedFrom === 'vtt' ? null : deps.transcripts.latest(projectDir, meta.id);
  const hasTranscript = await deps.files.exists(join(dir, transcriptFiles.json));
  const transcript = transcriptStatus(latestJob, hasTranscript);
  const tracks = await deps.files.audioTracks(dir);
  return toSummary(meta, tracks, transcript);
}
