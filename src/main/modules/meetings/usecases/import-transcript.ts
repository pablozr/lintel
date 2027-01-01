import { join } from 'node:path';
import type { ImportedTranscript } from '../../../../shared/contracts';
import { readableText } from '../../../platform/errors';
import { commitMessage, MEETINGS_FOLDER, type MeetingMeta } from '../domain/meeting';
import { meetingKey } from '../domain/speakers';
import { transcriptFiles, transcriptJson, transcriptMarkdown } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';
import { listMeetings } from './list-meetings';
import { reserveMeetingFolder } from './reserve-meeting-folder';

/** Cria a reunião do VTT escolhido: sem áudio, já transcrita, na data que a pessoa confirmou. */
export async function importTranscript(deps: MeetingsDeps, projectId: string, startedAt: string): Promise<ImportedTranscript> {
  const start = new Date(startedAt);
  if (!(start.getFullYear() >= 2000 && start.getFullYear() <= 2100)) throw new Error('Confira a data e a hora da reunião.');
  const transcript = deps.pendingImports.get(projectId);
  if (!transcript) throw new Error('Escolha o arquivo VTT de novo.');
  // Sai da fila antes de qualquer espera: um segundo clique não cria a reunião duas vezes.
  deps.pendingImports.delete(projectId);

  const projectDir = deps.projectDir(projectId);
  const meetingsDir = join(projectDir, MEETINGS_FOLDER);
  const { id, dir } = await reserveMeetingFolder(deps, meetingsDir, start);
  const durationSec = Math.ceil(transcript.segments.reduce((end, s) => Math.max(end, s.endMs), 0) / 1000);
  const meta: MeetingMeta = {
    id,
    mode: 'online',
    headphones: false,
    micLabel: '',
    startedAt: start.toISOString(),
    endedAt: new Date(start.getTime() + durationSec * 1000).toISOString(),
    durationSec,
    interrupted: false,
    importedFrom: 'vtt',
  };
  try {
    await deps.files.writeText(join(dir, transcriptFiles.json), transcriptJson(transcript));
    await deps.files.writeText(join(dir, transcriptFiles.markdown), transcriptMarkdown(id, transcript));
    // Vozes com este id são de uma gravação que existiu antes na pasta, não de quem fala aqui.
    deps.voices.saveClusters(meetingKey(projectDir, id), []);
    // A ficha por último: sem ela a pasta não aparece como reunião, nem se o app fechar no meio.
    await deps.files.writeMeta(dir, meta);
  } catch (error) {
    await deps.files.removeFolder(dir);
    deps.pendingImports.set(projectId, transcript);
    throw error;
  }
  let warning: string | null = null;
  try {
    await deps.git.commit(projectDir, [`${MEETINGS_FOLDER}/${id}`], commitMessage.importTranscript(id));
  } catch (error) {
    // A reunião já existe: tratar como falha faria a pessoa importar de novo e ter duas.
    warning = `A reunião foi importada e já está na lista, mas o git não gravou a versão dela. Não importe de novo. ${error instanceof Error ? readableText(error) : ''}`.trim();
  }
  // A importação já deu certo: se a lista falhar, a tela a relê, e nunca vira erro.
  const meetings = await listMeetings(deps, projectId).catch(() => {
    warning ??= 'A reunião foi importada. Não importe de novo: se ela ainda não aparecer, abra o projeto outra vez.';
    return [];
  });
  return { meetings, warning };
}
