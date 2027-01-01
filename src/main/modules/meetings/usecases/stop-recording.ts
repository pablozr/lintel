import { join } from 'node:path';
import type { MeetingSummary, StopRecordingInput } from '../../../../shared/contracts';
import { commitMessage, meetingFiles, MEETINGS_FOLDER, notesMarkdown, toSummary } from '../domain/meeting';
import { durationSec } from '../domain/wav';
import type { ActiveRecording, MeetingsDeps } from '../ports';
import { endInterrupted, saveEnded, unfinished } from './recover-recordings';

/**
 * Fecha as trilhas, grava ficha, `captura.json` e notas, e faz o commit do que é texto. Parar duas
 * vezes é uma parada só. Uma falha não para o resto: o que dá para guardar é guardado, e o erro sai no fim.
 */
export function stopRecording(deps: MeetingsDeps, input: StopRecordingInput): Promise<MeetingSummary> {
  const recording = deps.recordings.get(input.meetingId);
  if (!recording) return Promise.reject(new Error(`Nenhuma gravação em andamento com o id ${input.meetingId}.`));
  // Sai da memória mesmo com falha: ficar nela recusaria a próxima gravação, e a tela já esqueceu esta.
  recording.stopping ??= finish(deps, recording, input).finally(() => deps.recordings.delete(input.meetingId));
  return recording.stopping;
}

async function finish(deps: MeetingsDeps, recording: ActiveRecording, input: StopRecordingInput): Promise<MeetingSummary> {
  const { projectDir, dir, writers } = recording;
  // O rascunho some ao parar: a passada final o substitui. Ele é opcional e não atrapalha o resto.
  try {
    recording.captions?.session.close();
  } catch (error) {
    console.error('O texto ao vivo não fechou:', error);
  }
  recording.live?.controller.abort();

  const errors: unknown[] = [];
  const attempt = (step: Promise<unknown>) => step.catch((error: unknown) => void errors.push(error));
  // As notas só existem na memória: vão primeiro, para uma queda daqui em diante não as levar.
  if (input.notes.some((n) => n.text.trim()))
    await attempt(deps.files.writeText(join(dir, meetingFiles.notes), notesMarkdown(recording.meta.id, input.notes)));
  const notesLost = errors.length > 0;
  // Uma vez só cada trilha: depois de um erro, o arquivo já pode estar solto e fechar de novo não é seguro.
  for (const writer of Object.values(writers)) await attempt(writer.close());
  const tracksFailed = errors.length > Number(notesLost);
  await attempt(deps.files.writeCapture(dir, recording.capture));

  const meta = {
    ...recording.meta,
    endedAt: deps.clock.now().toISOString(),
    durationSec: durationSec(writers.mic?.dataBytes ?? 0),
  };
  // A ficha com `endedAt` vem por último: até ela, a próxima abertura do app recupera a gravação.
  await attempt(
    tracksFailed
      ? endInterrupted(deps, projectDir, dir, recording.meta)
      : saveEnded(deps, projectDir, dir, meta, commitMessage.record(meta.id)),
  );
  if (errors.length) throw await stopError(deps, recording, errors, notesLost);
  // Quem já usava o app não passa mais pela tela dos modelos: o motor do ao vivo chega aqui, para a próxima.
  deps.live.prepare(() => undefined, new AbortController().signal).catch((error: unknown) => console.error('O texto ao vivo não baixou:', error));
  return toSummary(meta, await deps.files.audioTracks(recording.dir), { state: 'na-fila', progress: 0, error: null });
}

/** A primeira falha é a causa; o que vem junto diz onde o áudio ficou, conferido na ficha que está no disco. */
async function stopError(deps: MeetingsDeps, { dir, meta: { id } }: ActiveRecording, errors: readonly unknown[], notesLost: boolean): Promise<Error> {
  for (const error of errors) console.error('Parar a gravação:', error);
  const [cause] = errors;
  const saved = (await deps.files.readMeta(dir))?.endedAt;
  const comesBack = !saved && (await unfinished(deps, dir, id).catch(() => null));
  const audio = saved
    ? 'O áudio foi guardado e a reunião está na lista.'
    : comesBack
      ? 'O áudio já gravado continua na pasta da reunião e será recuperado quando você reabrir o Lintel.'
      : `O áudio já gravado continua na pasta ${MEETINGS_FOLDER}/${id}.`;
  return new Error(`A gravação parou com um erro: ${cause instanceof Error ? cause.message : String(cause)}. ${audio}${notesLost ? ' As notas não foram salvas.' : ''}`, { cause });
}
