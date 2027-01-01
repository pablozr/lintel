import { join } from 'node:path';
import { SAMPLE_RATE, type ImportedTranscript } from '../../../../shared/contracts';
import { commitFailure, readableText } from '../../../platform/errors';
import { bytesNeeded, incomplete, MAX_RECORDING_SECONDS, readableError, recordingError } from '../domain/audio-import';
import { commitMessage, meetingFiles, MEETINGS_FOLDER, type MeetingMeta } from '../domain/meeting';
import { meetingKey } from '../domain/speakers';
import { durationSec } from '../domain/wav';
import type { MeetingsDeps, TrackWriter } from '../ports';
import { listMeetings } from './list-meetings';
import { reserveMeetingFolder } from './reserve-meeting-folder';

/**
 * Cria a reunião da gravação escolhida, com uma trilha só (`mic.wav`, modo presencial: várias vozes,
 * com diarização) e a põe na fila da transcrição. Devolve null se a pessoa cancelar. Cancelada, com
 * erro ou com o app fechado no meio, não fica reunião pela metade: a ficha é a última a ser gravada.
 */
export async function importRecording(
  deps: MeetingsDeps,
  projectId: string,
  startedAt: string,
  onProgress: (fraction: number) => void = () => {},
): Promise<ImportedTranscript | null> {
  const start = new Date(startedAt);
  if (!(start.getFullYear() >= 2000 && start.getFullYear() <= 2100)) throw new Error('Confira a data e a hora da reunião.');
  const pending = deps.pendingRecordings.get(projectId);
  if (!pending) throw new Error('Escolha o arquivo de novo.');
  if (deps.recordingImport.current) throw new Error('Há outra gravação sendo importada. Espere ela terminar.');
  // Antes de qualquer espera: um segundo clique não cria a reunião duas vezes.
  deps.pendingRecordings.delete(projectId);
  const projectDir = deps.projectDir(projectId);
  const controller = new AbortController();
  let finish!: () => void;
  const done = new Promise<void>((resolve) => (finish = resolve));
  deps.recordingImport.current = { projectDir, controller, done };
  try {
    const meta = await writeMeeting(deps, projectDir, pending, start, controller.signal, onProgress);
    return await publish(deps, projectId, projectDir, meta);
  } catch (error) {
    if (controller.signal.aborted) return null;
    // A escolha volta, para dar para tentar de novo, salvo se outra foi feita no meio.
    if (!deps.pendingRecordings.has(projectId)) deps.pendingRecordings.set(projectId, pending);
    throw readableError(error);
  } finally {
    deps.recordingImport.current = null;
    finish();
  }
}

/** Resolve quando a importação cancelada já apagou o que tinha gravado. */
export function cancelRecordingImport(deps: MeetingsDeps): Promise<void> {
  const current = deps.recordingImport.current;
  current?.controller.abort();
  return current?.done ?? Promise.resolve();
}

async function writeMeeting(
  deps: MeetingsDeps,
  projectDir: string,
  { path, seconds }: { path: string; seconds: number | null },
  start: Date,
  signal: AbortSignal,
  onProgress: (fraction: number) => void,
): Promise<MeetingMeta> {
  const meetingsDir = join(projectDir, MEETINGS_FOLDER);
  if (seconds !== null) {
    const free = await deps.files.freeBytes(meetingsDir);
    if (free !== null && free < bytesNeeded(seconds)) throw recordingError('disco');
  }
  signal.throwIfAborted();
  const { id, dir } = await reserveMeetingFolder(deps, meetingsDir, start);
  let writer: TrackWriter | null = null;
  try {
    await deps.files.writeText(join(dir, meetingFiles.importing), '');
    writer = await deps.files.openTrack(join(dir, meetingFiles.track('mic')));
    const track = writer;
    const decoded = await deps.audioDecoding.decode(
      path,
      async (pcm) => {
        signal.throwIfAborted();
        if (durationSec(track.dataBytes + pcm.byteLength) > MAX_RECORDING_SECONDS) throw recordingError('longo');
        await track.append(pcm);
        if (seconds) onProgress(Math.min(1, track.dataBytes / (seconds * SAMPLE_RATE * 2)));
      },
      signal,
    );
    signal.throwIfAborted();
    const duration = durationSec(track.dataBytes);
    if (!duration) throw recordingError('vazio');
    if (incomplete(decoded.seconds, duration)) throw recordingError('corrompido');
    writer = null;
    await track.close();
    // Vozes com este id são de uma gravação que existiu antes na pasta, não de quem fala aqui.
    deps.voices.saveClusters(meetingKey(projectDir, id), []);
    const meta: MeetingMeta = {
      id,
      mode: 'presencial',
      headphones: false,
      micLabel: '',
      startedAt: start.toISOString(),
      endedAt: new Date(start.getTime() + duration * 1000).toISOString(),
      durationSec: duration,
      interrupted: false,
      importedFrom: 'audio',
    };
    signal.throwIfAborted();
    // A ficha por último: sem ela a pasta não aparece como reunião.
    await deps.files.writeMeta(dir, meta);
    // Se a marca ficar, a próxima abertura a tira: com ficha, a reunião está inteira.
    await deps.files.removeFile(join(dir, meetingFiles.importing)).catch(() => undefined);
    return meta;
  } catch (error) {
    await writer?.close().catch(() => undefined);
    // Se apagar falhar, a marca fica e a próxima abertura tenta de novo.
    await discardImport(deps, dir).catch(() => undefined);
    throw error;
  }
}

/** Apaga o que uma importação gravou. O áudio sai primeiro: se ele estiver preso, a marca continua lá. */
export async function discardImport(deps: MeetingsDeps, dir: string): Promise<void> {
  await deps.files.removeFile(join(dir, meetingFiles.track('mic')));
  await deps.files.removeFolder(dir);
}

/** A reunião já existe: nada daqui para a frente vira erro, para ela não ser importada duas vezes. */
async function publish(deps: MeetingsDeps, projectId: string, projectDir: string, meta: MeetingMeta): Promise<ImportedTranscript> {
  const warnings: string[] = [];
  const reason = (error: unknown) => (error instanceof Error ? readableText(error) : '');
  try {
    await deps.git.commit(projectDir, [`${MEETINGS_FOLDER}/${meta.id}`], commitMessage.importRecording(meta.id));
  } catch (error) {
    warnings.push(`A reunião foi importada e já está na lista, mas o git não gravou a versão dela. Não importe de novo. ${commitFailure(error)}`);
  }
  try {
    deps.transcripts.enqueue({ projectDir, meetingId: meta.id });
  } catch (error) {
    warnings.push(`A reunião foi importada, mas não entrou na fila de transcrição. Não importe de novo: use "Transcrever" na lista. ${reason(error)}`.trim());
  }
  const meetings = await listMeetings(deps, projectId).catch(() => {
    if (!warnings.length)
      warnings.push('A reunião foi importada. Não importe de novo: se ela ainda não aparecer, abra o projeto outra vez.');
    return [];
  });
  return { meetings, warning: warnings.join(' ') || null };
}
