import { join } from 'node:path';
import { MEETINGS_FOLDER } from '../domain/meeting';
import type { MeetingsDeps } from '../ports';

/** O que está escrevendo nas reuniões do projeto agora, ou null. */
export async function meetingInProgress(deps: MeetingsDeps, projectDir: string): Promise<'gravando' | 'importando' | 'transcrevendo' | null> {
  if ([...deps.recordings.values()].some((r) => r.projectDir === projectDir)) return 'gravando';
  if (deps.recordingImport.current?.projectDir === projectDir) return 'importando';
  for (const folder of await deps.files.folders(join(projectDir, MEETINGS_FOLDER)))
    if (deps.transcripts.latest(projectDir, folder)?.state === 'rodando') return 'transcrevendo';
  return null;
}
