import { join } from 'node:path';
import type { MeetingSummary } from '../../../../shared/contracts';
import { MEETINGS_FOLDER } from '../domain/meeting';
import type { MeetingsDeps } from '../ports';
import { meetingSummary } from './read-meeting';

/** As reuniões do projeto, da mais recente para a mais antiga. */
export async function listMeetings(deps: MeetingsDeps, projectId: string): Promise<MeetingSummary[]> {
  const projectDir = deps.projectDir(projectId);
  const meetingsDir = join(projectDir, MEETINGS_FOLDER);
  const meetings: MeetingSummary[] = [];
  for (const folder of await deps.files.folders(meetingsDir)) {
    const dir = join(meetingsDir, folder);
    const meta = await deps.files.readMeta(dir);
    if (!meta || meta.id !== folder) continue;
    meetings.push(await meetingSummary(deps, projectDir, dir, meta));
  }
  return meetings.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}
