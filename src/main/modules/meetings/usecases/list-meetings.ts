import { join } from 'node:path';
import type { MeetingSummary } from '../../../../shared/contracts';
import { MEETINGS_FOLDER, toSummary } from '../domain/meeting';
import type { MeetingsDeps } from '../ports';

/** As reuniões do projeto, da mais recente para a mais antiga. */
export async function listMeetings(deps: MeetingsDeps, projectId: string): Promise<MeetingSummary[]> {
  const meetingsDir = join(deps.projectDir(projectId), MEETINGS_FOLDER);
  const meetings: MeetingSummary[] = [];
  for (const folder of await deps.files.folders(meetingsDir)) {
    const dir = join(meetingsDir, folder);
    const meta = await deps.files.readMeta(dir);
    if (meta) meetings.push(toSummary(meta, await deps.files.audioTracks(dir)));
  }
  return meetings.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}
