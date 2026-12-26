import { join } from 'node:path';
import { commitMessage, meetingFiles, MEETINGS_FOLDER, tracksFor } from '../domain/meeting';
import { durationSec } from '../domain/wav';
import type { MeetingsDeps } from '../ports';

/**
 * Ao abrir o app: uma reunião sem `endedAt` é uma gravação que caiu no meio. O cabeçalho dos WAVs
 * é acertado pelo tamanho do arquivo, a ficha é fechada como interrompida e o que foi gravado entra
 * na fila da transcrição. Devolve os ids recuperados.
 */
export async function recoverRecordings(deps: MeetingsDeps): Promise<string[]> {
  const recovered: string[] = [];
  const reader = await deps.files.recoveryReader();
  for (const projectDir of deps.projectDirs()) {
    const meetingsDir = join(projectDir, MEETINGS_FOLDER);
    const folders = await deps.files.folders(meetingsDir);
    // Limita a quantidade de arquivos abertos e mantém reparos, commits e jobs em ordem.
    for (let i = 0; i < folders.length; i += 32) {
      const batch = folders.slice(i, i + 32).filter((folder) => !deps.recordings.has(folder));
      const entries = await Promise.all(batch.map(async (folder) => {
        const dir = join(meetingsDir, folder);
        return { dir, meta: await reader.read(dir) };
      }));
      for (const { dir, meta } of entries) {
        if (!meta || meta.endedAt || !Number.isFinite(Date.parse(meta.startedAt))) continue;
        let micBytes = 0;
        for (const track of tracksFor(meta.mode)) {
          const bytes = await deps.files.repairTrack(join(dir, meetingFiles.track(track)));
          if (track === 'mic') micBytes = bytes ?? 0;
        }
        const seconds = durationSec(micBytes);
        const endedAt = new Date(new Date(meta.startedAt).getTime() + seconds * 1000).toISOString();
        await deps.files.writeMeta(dir, { ...meta, endedAt, durationSec: seconds, interrupted: true });
        await deps.git.commit(projectDir, [`${MEETINGS_FOLDER}/${meta.id}`], commitMessage.recover(meta.id));
        deps.transcripts.enqueue({ projectDir, meetingId: meta.id });
        recovered.push(meta.id);
      }
    }
  }
  await reader.save();
  return recovered;
}
