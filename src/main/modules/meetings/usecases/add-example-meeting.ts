import { join } from 'node:path';
import type { MeetingSummary } from '../../../../shared/contracts';
import { exampleMeeting } from '../domain/example-meeting';
import { commitMessage, meetingFiles, MEETINGS_FOLDER, notesMarkdown } from '../domain/meeting';
import { transcriptFiles, transcriptJson, transcriptMarkdown } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';
import { onlyCommitFailed } from './correction-files';
import { listMeetings } from './list-meetings';

/** Põe no projeto a reunião de exemplo, já transcrita. Se ela já está lá, com ou sem correções, não muda nada. */
export async function addExampleMeeting(deps: MeetingsDeps, projectId: string): Promise<MeetingSummary[]> {
  const projectDir = deps.projectDir(projectId);
  const { meta, transcript, notes } = exampleMeeting();
  const dir = join(projectDir, MEETINGS_FOLDER, meta.id);
  const paths = [`${MEETINGS_FOLDER}/${meta.id}`];
  if (!(await deps.files.readMeta(dir))) {
    await deps.files.writeText(join(dir, meetingFiles.notes), notesMarkdown(meta.id, notes));
    await deps.files.writeText(join(dir, transcriptFiles.json), transcriptJson(transcript));
    await deps.files.writeText(join(dir, transcriptFiles.markdown), transcriptMarkdown(meta.id, transcript));
    // A ficha por último: sem ela a pasta não aparece como reunião, e pedir de novo grava tudo.
    await deps.files.writeMeta(dir, meta);
    await deps.git.commit(projectDir, paths, commitMessage.example(meta.id)).catch(onlyCommitFailed);
  }
  // Só o commit que falhou: o que a pessoa mudou nela depois não entra.
  else await deps.git.retry(projectDir, paths).catch(onlyCommitFailed);
  return listMeetings(deps, projectId);
}
