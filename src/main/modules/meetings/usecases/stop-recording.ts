import { join } from 'node:path';
import type { MeetingSummary, StopRecordingInput } from '../../../../shared/contracts';
import { commitMessage, meetingFiles, MEETINGS_FOLDER, notesMarkdown, toSummary } from '../domain/meeting';
import { durationSec } from '../domain/wav';
import type { MeetingsDeps } from '../ports';

/** Fecha as trilhas, grava ficha, `captura.json` e notas, e faz o commit do que é texto. */
export async function stopRecording(deps: MeetingsDeps, input: StopRecordingInput): Promise<MeetingSummary> {
  const recording = deps.recordings.get(input.meetingId);
  if (!recording) throw new Error(`Nenhuma gravação em andamento com o id ${input.meetingId}.`);
  deps.recordings.delete(input.meetingId);
  // O rascunho some ao parar: a passada final o substitui.
  recording.captions?.session.close();
  recording.live?.controller.abort();
  for (const writer of Object.values(recording.writers)) await writer.close();
  const meta = {
    ...recording.meta,
    endedAt: deps.clock.now().toISOString(),
    durationSec: durationSec(recording.writers.mic?.dataBytes ?? 0),
  };
  await deps.files.writeMeta(recording.dir, meta);
  await deps.files.writeCapture(recording.dir, recording.capture);
  if (input.notes.some((n) => n.text.trim()))
    await deps.files.writeText(join(recording.dir, meetingFiles.notes), notesMarkdown(meta.id, input.notes));
  await deps.git.commit(recording.projectDir, [`${MEETINGS_FOLDER}/${meta.id}`], commitMessage.record(meta.id));
  // A passada final roda em segundo plano, numa fila durável (ADR-0021).
  deps.transcripts.enqueue({ projectDir: recording.projectDir, meetingId: meta.id });
  // Quem já usava o app não passa mais pela tela dos modelos: o motor do ao vivo chega aqui, para a próxima.
  deps.live.prepare(() => undefined, new AbortController().signal).catch((error: unknown) => console.error('O texto ao vivo não baixou:', error));
  return toSummary(meta, await deps.files.audioTracks(recording.dir), { state: 'na-fila', progress: 0, error: null });
}
