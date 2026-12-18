import { join } from 'node:path';
import type { TranscriptLine } from '../../../../shared/contracts';
import { assertMeetingId, MEETINGS_FOLDER } from '../domain/meeting';
import { parseTranscriptJson, transcriptFiles } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';

/** As falas da transcrição final, para a tela tocar o áudio de cada uma. Vazio se ainda não há transcrição. */
export async function readTranscript(deps: MeetingsDeps, projectId: string, meetingId: string): Promise<TranscriptLine[]> {
  assertMeetingId(meetingId);
  const text = await deps.files.readText(join(deps.projectDir(projectId), MEETINGS_FOLDER, meetingId, transcriptFiles.json));
  return text === null ? [] : parseTranscriptJson(text);
}
