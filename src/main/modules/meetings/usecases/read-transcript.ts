import { join } from 'node:path';
import type { MeetingTranscript } from '../../../../shared/contracts';
import { assertMeetingId, meetingFiles, MEETINGS_FOLDER, parseNotesMarkdown } from '../domain/meeting';
import { parseTranscriptJson, transcriptFiles } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';

/**
 * As falas da transcrição final, para a tela tocar o áudio de cada uma, e as notas da gravação,
 * para aparecerem no tempo em que foram escritas. Sem transcrição ainda, as falas vêm vazias.
 */
export async function readTranscript(deps: MeetingsDeps, projectId: string, meetingId: string): Promise<MeetingTranscript> {
  assertMeetingId(meetingId);
  const dir = join(deps.projectDir(projectId), MEETINGS_FOLDER, meetingId);
  const [json, notes] = await Promise.all([
    deps.files.readText(join(dir, transcriptFiles.json)),
    deps.files.readText(join(dir, meetingFiles.notes)),
  ]);
  return { lines: json === null ? [] : parseTranscriptJson(json), notes: notes === null ? [] : parseNotesMarkdown(notes) };
}
