import { join } from 'node:path';
import { commitMessage, meetingFiles, MEETINGS_FOLDER, tracksFor, type MeetingMeta } from '../domain/meeting';
import { durationSec } from '../domain/wav';
import type { MeetingsDeps } from '../ports';
import { discardImport } from './import-recording';

/**
 * Ao abrir o app: uma reunião sem `endedAt` é uma gravação que caiu no meio. O cabeçalho dos WAVs
 * é acertado pelo tamanho do arquivo, a ficha é fechada como interrompida e o que foi gravado entra
 * na fila da transcrição. Devolve os ids recuperados.
 */
export async function recoverRecordings(deps: MeetingsDeps): Promise<string[]> {
  const recovered: string[] = [];
  for (const projectDir of deps.projectDirs()) {
    const meetingsDir = join(projectDir, MEETINGS_FOLDER);
    const folders = await deps.files.folders(meetingsDir);
    // Limita a quantidade de arquivos abertos e mantém reparos, commits e jobs em ordem.
    const batchSize = 32;
    for (let i = 0; i < folders.length; i += batchSize) {
      const batch = folders.slice(i, i + batchSize);
      const inactive = batch.filter((folder) => !deps.recordings.has(folder));
      const entries = await Promise.all(inactive.map(async (folder) => {
        const dir = join(meetingsDir, folder);
        const meta = await deps.files.readMeta(dir, { skipFinished: true });
        return { folder, dir, meta };
      }));
      for (const { folder, dir, meta } of entries) {
        // Uma pasta presa (antivírus, arquivo aberto) não para as outras: fica para a próxima abertura.
        try {
          if (await cleanUpImport(deps, dir)) continue;
          if (!meta || meta.id !== folder || meta.endedAt || !Number.isFinite(Date.parse(meta.startedAt))) continue;
          // Uma gravação que caiu aqui deixou as trilhas. Sem nenhuma, a ficha veio pelo git de outra máquina.
          if (!(await deps.files.audioTracks(dir)).length) continue;
          await endInterrupted(deps, projectDir, dir, meta);
          recovered.push(meta.id);
        } catch (error) {
          console.error(`Não foi possível recuperar a reunião ${folder}:`, error);
        }
      }
    }
  }
  return recovered;
}

/** Encerra como interrompida, com o que está no disco, uma gravação que caiu ou cujas trilhas não fecharam bem. */
export async function endInterrupted(deps: MeetingsDeps, projectDir: string, dir: string, meta: MeetingMeta): Promise<void> {
  let micBytes = 0;
  for (const track of tracksFor(meta.mode)) {
    const bytes = await deps.files.repairTrack(join(dir, meetingFiles.track(track)));
    if (track === 'mic') micBytes = bytes ?? 0;
  }
  const seconds = durationSec(micBytes);
  const endedAt = new Date(new Date(meta.startedAt).getTime() + seconds * 1000).toISOString();
  await saveEnded(deps, projectDir, dir, { ...meta, endedAt, durationSec: seconds, interrupted: true }, commitMessage.recover(meta.id));
}

/** Grava a ficha encerrada, faz o commit e põe a passada final na fila durável (ADR-0021). */
export async function saveEnded(deps: MeetingsDeps, projectDir: string, dir: string, meta: MeetingMeta, message: string): Promise<void> {
  await deps.files.writeMeta(dir, meta);
  try {
    await deps.git.commit(projectDir, [`${MEETINGS_FOLDER}/${meta.id}`], message);
  } finally {
    // Com a ficha encerrada, a próxima abertura não olha mais esta reunião: sem o commit, ela é transcrita mesmo assim.
    deps.transcripts.enqueue({ projectDir, meetingId: meta.id });
  }
}

/** O que sobrou de uma importação de gravação que o app não terminou. True se a pasta saiu. */
async function cleanUpImport(deps: MeetingsDeps, dir: string): Promise<boolean> {
  const marker = join(dir, meetingFiles.importing);
  if (!(await deps.files.exists(marker))) return false;
  const metaPath = join(dir, meetingFiles.meta);
  if (await deps.files.exists(metaPath)) {
    if (await deps.files.readMeta(dir)) {
      await deps.files.removeFile(marker);
      return false;
    }
    // `readMeta` devolve null até para ficha presa: aqui a leitura lança, e a pasta fica para depois.
    // Ficha que chegou a `startedAt` e não se lê foi mexida à mão: não se apaga.
    if ((await deps.files.readText(metaPath))?.includes('\nstartedAt:')) return false;
  }
  await discardImport(deps, dir);
  return true;
}
