import { join } from 'node:path';
import type { MeetingSummary } from '../../../../shared/contracts';
import { MEETINGS_FOLDER } from '../domain/meeting';
import type { MeetingsDeps } from '../ports';
import { listMeetings } from './list-meetings';

/** "Transcrever": a primeira vez numa reunião antiga, ou de novo depois de uma falha. */
export async function transcribeAgain(deps: MeetingsDeps, projectId: string, meetingId: string): Promise<MeetingSummary[]> {
  if (meetingId.includes('/') || meetingId.includes('\\') || meetingId.startsWith('.'))
    throw new Error(`Reunião inválida: ${meetingId}`);
  const projectDir = deps.projectDir(projectId);
  const dir = join(projectDir, MEETINGS_FOLDER, meetingId);
  const meta = await deps.files.readMeta(dir);
  if (!meta?.endedAt) throw new Error(`Reunião não encontrada: ${meetingId}`);
  if ((await deps.files.audioTracks(dir)).length === 0) throw new Error('O áudio desta reunião foi apagado.');
  const job = deps.transcripts.latest(projectDir, meetingId);
  if (job?.state === 'falhou') deps.transcripts.retry(job.id);
  else if (!job || job.state === 'pronto') deps.transcripts.enqueue({ projectDir, meetingId, model: deps.transcriptModel() });
  return listMeetings(deps, projectId);
}
