import type { ChosenTranscript } from '../../../../shared/contracts';
import { MAX_RECORDING_SECONDS, recordingError } from '../domain/audio-import';
import type { MeetingsDeps } from '../ports';

/**
 * Abre o seletor e confere o cabeçalho do áudio ou vídeo escolhido. O caminho fica no processo
 * principal até a pessoa confirmar a data. Arquivo recusado aqui não cria nada.
 */
export async function chooseRecording(deps: MeetingsDeps, projectId: string): Promise<ChosenTranscript | null> {
  deps.pendingRecordings.delete(projectId);
  const file = await deps.recordingFile.choose();
  if (!file) return null;
  const { seconds } = await deps.audioDecoding.probe(file.path);
  if (seconds !== null && seconds > MAX_RECORDING_SECONDS) throw recordingError('longo');
  deps.pendingRecordings.set(projectId, { path: file.path, seconds });
  return { fileName: file.name, modifiedAt: file.modifiedAt };
}
