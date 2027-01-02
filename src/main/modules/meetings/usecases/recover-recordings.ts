import { join } from 'node:path';
import { commitMessage, meetingFiles, MEETINGS_FOLDER, rebuildMeta, tracksFor, type MeetingMeta } from '../domain/meeting';
import { transcriptFiles } from '../domain/transcript';
import { durationSec } from '../domain/wav';
import type { MeetingsDeps } from '../ports';
import { discardImport } from './import-recording';
import { recoverMarkdown } from './transcript-pair';

/**
 * Ao abrir o app: uma reunião sem `endedAt`, ou que perdeu a ficha, é uma gravação que caiu no meio. O cabeçalho dos WAVs
 * é acertado pelo tamanho do arquivo, a ficha é fechada como interrompida e o que foi gravado entra
 * na fila da transcrição. Devolve os ids recuperados, sem esperar os commits: a janela só abre depois daqui.
 */
export async function recoverRecordings(services: MeetingsDeps): Promise<string[]> {
  const deps: MeetingsDeps = {
    ...services,
    git: {
      commit: async (...args) =>
        void services.git.commit(...args).catch((error: unknown) => console.error('Commit da reunião recuperada:', error)),
      retry: (...args) => services.git.retry(...args),
    },
  };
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
        // O erro espera a vez da pasta, para não parar as outras.
        const found = await Promise.allSettled([unfinished(deps, dir, folder)]);
        return { folder, dir, found: found[0] };
      }));
      for (const { folder, dir, found } of entries) {
        // Uma pasta presa (antivírus, arquivo aberto) não para as outras: fica para a próxima abertura.
        try {
          if (await cleanUpImport(deps, dir)) continue;
          // Um `.md` preso não impede de recuperar a gravação.
          await recoverMarkdown(deps, dir, folder).catch((error: unknown) => console.error(`O ${transcriptFiles.markdown} de ${folder} ficou para depois:`, error));
          if (found.status === 'rejected') throw found.reason;
          const meta = found.value;
          if (!meta) continue;
          // A cópia ao lado da ficha já estava encerrada: só faltou ela tomar o lugar.
          if (!meta.endedAt) await endInterrupted(deps, projectDir, dir, meta);
          else if (await transcribed(deps, dir)) {
            await deps.files.writeMeta(dir, meta);
            await deps.git.commit(projectDir, [`${MEETINGS_FOLDER}/${meta.id}`], commitMessage.record(meta.id));
          } else await saveEnded(deps, projectDir, dir, meta, commitMessage.record(meta.id));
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

/** Grava a ficha encerrada, põe a passada final na fila durável (ADR-0021) e faz o commit. */
export async function saveEnded(deps: MeetingsDeps, projectDir: string, dir: string, meta: MeetingMeta, message: string): Promise<void> {
  try {
    await deps.files.writeMeta(dir, meta);
  } catch (error) {
    // O texto pode ter chegado ao disco antes do erro. Encerrada, a próxima abertura não olha mais esta reunião.
    if ((await deps.files.readMeta(dir))?.endedAt)
      await publish(deps, projectDir, meta.id, message).catch((next: unknown) => console.error(`Depois da ficha de ${meta.id}:`, next));
    throw error;
  }
  await publish(deps, projectDir, meta.id, message);
}

async function publish(deps: MeetingsDeps, projectDir: string, meetingId: string, message: string): Promise<void> {
  try {
    // Antes do git: com a ficha encerrada, a próxima abertura não olha mais esta reunião. Preso ou com o app fechado
    // no meio do commit, ela é transcrita mesmo assim.
    deps.transcripts.enqueue({ projectDir, meetingId });
  } finally {
    // Pedido sem espera no meio: entra na fila do git antes do commit da transcrição.
    await deps.git.commit(projectDir, [`${MEETINGS_FOLDER}/${meetingId}`], message);
  }
}

/**
 * A ficha de uma gravação que não foi encerrada, refeita se ela se perdeu. Null se não há o que recuperar:
 * reunião encerrada, sem áudio, ou um começo desfeito, que só tem o cabeçalho das trilhas.
 */
export async function unfinished(deps: MeetingsDeps, dir: string, folder: string): Promise<MeetingMeta | null> {
  const meta = await deps.files.readMeta(dir, { skipFinished: true });
  if (meta) {
    if (meta.id !== folder || meta.endedAt || !Number.isFinite(Date.parse(meta.startedAt))) return null;
    // Uma gravação que caiu aqui deixou as trilhas. Sem nenhuma, a ficha veio pelo git de outra máquina.
    return (await deps.files.audioTracks(dir)).length ? meta : null;
  }
  const left = await deps.files.lostMeta(dir);
  if (!left) return null;
  const tracks = await deps.files.audioTracks(dir);
  // A cópia completa traz a ficha inteira: ela volta sem olhar o áudio, que já pode ter sido apagado.
  if (left.endedAt && (await transcribed(deps, dir))) return rebuildMeta(folder, left, tracks);
  const samples = await Promise.all(tracks.map((track) => deps.files.trackSamples(join(dir, meetingFiles.track(track)))));
  if (!samples.some(Boolean)) return null;
  // Transcrever de novo passaria por cima do texto e das correções.
  if (await transcribed(deps, dir)) throw new Error('A ficha se perdeu depois de a reunião ser transcrita.');
  return rebuildMeta(folder, left, tracks);
}

const transcribed = (deps: MeetingsDeps, dir: string) => deps.files.exists(join(dir, transcriptFiles.json));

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
