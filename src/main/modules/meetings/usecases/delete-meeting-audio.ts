import { join } from 'node:path';
import type { MeetingSummary } from '../../../../shared/contracts';
import { MEETINGS_FOLDER } from '../domain/meeting';
import type { MeetingsDeps } from '../ports';
import { listMeetings } from './list-meetings';

/** "Apagar áudio desta reunião" (ADR-0018): some com os WAVs e mantém ficha, notas e transcrição. */
export async function deleteMeetingAudio(deps: MeetingsDeps, projectId: string, meetingId: string): Promise<MeetingSummary[]> {
  if (deps.recordings.has(meetingId)) throw new Error('Esta reunião ainda está gravando. Pare a gravação antes.');
  if (meetingId.includes('/') || meetingId.includes('\\') || meetingId.startsWith('.'))
    throw new Error(`Reunião inválida: ${meetingId}`);
  const dir = join(deps.projectDir(projectId), MEETINGS_FOLDER, meetingId);
  if (!(await deps.files.readMeta(dir))) throw new Error(`Reunião não encontrada: ${meetingId}`);
  const job = deps.transcripts.latest(deps.projectDir(projectId), meetingId);
  if (job && ['na-fila', 'rodando', 'pausado'].includes(job.state))
    throw new Error('A transcrição desta reunião ainda não terminou. Apague o áudio depois dela.');
  await deps.files.deleteAudio(dir);
  return listMeetings(deps, projectId);
}
