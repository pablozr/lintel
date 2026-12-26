import { join } from 'node:path';
import type { AudioRetention } from '../../../../shared/contracts';
import { audioExpired, MEETINGS_FOLDER } from '../domain/meeting';
import { readTranscriptJson, transcriptFiles } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';
import { listMeetings } from './list-meetings';

/**
 * O prazo do projeto e as reuniões com áudio vencido (ADR-0032). Só entra reunião transcrita e com a
 * transcrição no disco: sem ela, o áudio é a única cópia do que foi dito.
 */
export async function listExpiredAudio(deps: MeetingsDeps, projectId: string): Promise<AudioRetention> {
  const days = await deps.audioDays(projectId);
  if (!days) return { days: null, expired: [] };
  const meetingsDir = join(deps.projectDir(projectId), MEETINGS_FOLDER);
  const expired = [];
  for (const meeting of await listMeetings(deps, projectId)) {
    if (!meeting.audio.length || meeting.transcript?.state !== 'pronta' || deps.recordings.has(meeting.id)) continue;
    if (!audioExpired(meeting.endedAt ?? meeting.startedAt, days, deps.clock.now())) continue;
    const text = await deps.files.readText(join(meetingsDir, meeting.id, transcriptFiles.json));
    if (text && readTranscriptJson(text, { strict: true })) expired.push(meeting);
  }
  return { days, expired };
}
