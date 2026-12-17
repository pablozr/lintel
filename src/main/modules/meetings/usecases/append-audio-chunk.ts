import type { AudioChunk } from '../../../../shared/contracts';
import type { MeetingsDeps } from '../ports';

/** De quantos em quantos pedaços o `captura.json` é regravado durante a gravação. */
const CAPTURE_EVERY = 30;

/** Acrescenta um pedaço às trilhas. O cabeçalho do WAV é atualizado junto, então uma queda perde só o pedaço em curso. */
export async function appendAudioChunk(deps: MeetingsDeps, chunk: AudioChunk): Promise<void> {
  const recording = deps.recordings.get(chunk.meetingId);
  if (!recording) throw new Error(`Nenhuma gravação em andamento com o id ${chunk.meetingId}.`);
  await recording.writers.mic?.append(new Uint8Array(chunk.mic));
  if (chunk.sistema) await recording.writers.sistema?.append(new Uint8Array(chunk.sistema));
  recording.capture.push({ sample: chunk.sampleIndex, perfNow: chunk.perfNow });
  if (recording.capture.length % CAPTURE_EVERY === 0) await deps.files.writeCapture(recording.dir, recording.capture);
}
