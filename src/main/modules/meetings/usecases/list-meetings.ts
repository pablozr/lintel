import { join } from 'node:path';
import type { MeetingSummary } from '../../../../shared/contracts';
import { MEETINGS_FOLDER, toSummary } from '../domain/meeting';
import { transcriptFiles, transcriptStatus } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';

/** As reuniões do projeto, da mais recente para a mais antiga. */
export async function listMeetings(deps: MeetingsDeps, projectId: string): Promise<MeetingSummary[]> {
  const projectDir = deps.projectDir(projectId);
  const meetingsDir = join(projectDir, MEETINGS_FOLDER);
  const meetings: MeetingSummary[] = [];
  for (const folder of await deps.files.folders(meetingsDir)) {
    const dir = join(meetingsDir, folder);
    const meta = await deps.files.readMeta(dir);
    if (!meta || meta.id !== folder) continue;
    const transcript = transcriptStatus(
      deps.transcripts.latest(projectDir, meta.id),
      await deps.files.exists(join(dir, transcriptFiles.json)),
    );
    meetings.push(toSummary(meta, await deps.files.audioTracks(dir), transcript));
  }
  return meetings.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}
