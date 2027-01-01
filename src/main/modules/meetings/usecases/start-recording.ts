import { join } from 'node:path';
import type { MeetingSummary, StartRecordingInput, Track } from '../../../../shared/contracts';
import { meetingFiles, MEETINGS_FOLDER, toSummary, tracksFor, type MeetingMeta } from '../domain/meeting';
import type { MeetingsDeps, TrackWriter } from '../ports';
import { openCaptions, whisperDraft } from './live-captions';
import { reserveMeetingFolder } from './reserve-meeting-folder';

/** A gravação só entra em `recordings` depois de várias esperas: até lá, é isto que recusa outro começo. */
const starting = new WeakSet<MeetingsDeps>();

/** Cria `reunioes/<id>/` com a ficha e as trilhas vazias. Os pedaços chegam depois, por `appendAudioChunk`. */
export async function startRecording(deps: MeetingsDeps, input: StartRecordingInput): Promise<MeetingSummary> {
  if (deps.recordings.size > 0 || starting.has(deps)) throw new Error('Já há uma gravação em andamento. Pare a atual antes de começar outra.');
  starting.add(deps);
  try {
    return await createRecording(deps, input);
  } finally {
    starting.delete(deps);
  }
}

async function createRecording(deps: MeetingsDeps, input: StartRecordingInput): Promise<MeetingSummary> {
  const projectDir = deps.projectDir(input.projectId);
  const meetingsDir = join(projectDir, MEETINGS_FOLDER);
  const start = deps.clock.now();
  const { id, dir } = await reserveMeetingFolder(deps, meetingsDir, start);
  const meta: MeetingMeta = {
    id,
    mode: input.mode,
    headphones: input.headphones,
    micLabel: input.micLabel,
    startedAt: start.toISOString(),
    endedAt: null,
    durationSec: 0,
    interrupted: false,
  };
  const tracks = tracksFor(input.mode);
  const writers: Partial<Record<Track, TrackWriter>> = {};
  try {
    for (const track of tracks) writers[track] = await deps.files.openTrack(join(dir, meetingFiles.track(track)));
    // Sem `endedAt`: se o app cair, é assim que a reabertura sabe que precisa recuperar.
    await deps.files.writeMeta(dir, meta);
    const leak = { listening: input.headphones && tracks.includes('sistema'), found: false, mic: [], system: [], samples: 0 };
    // De fone, cada trilha tem um falante. Senão o microfone pega todo mundo e vai sozinho.
    const captions = await openCaptions(deps, tracks, input.headphones && tracks.includes('sistema'));
    const live = captions ? null : whisperDraft(deps, 0);
    deps.recordings.set(id, { projectDir, dir, meta, writers, capture: [], leak, captions, live });
  } catch (error) {
    await discardStart(deps, dir, Object.values(writers));
    throw error;
  }
  deps.prewarmPhysicalCores?.();
  return toSummary(meta, tracks);
}

/**
 * Desfaz um começo que falhou. Só vale antes de a gravação entrar em `recordings`: até lá nenhum
 * áudio chega às trilhas, e a pasta é a que esta chamada reservou. Uma falha aqui não para o resto
 * nem troca o erro que a pessoa vai ver.
 */
async function discardStart(deps: MeetingsDeps, dir: string, writers: readonly TrackWriter[]): Promise<void> {
  const failed = (error: unknown) => console.error('Não foi possível desfazer o começo da gravação:', error);
  for (const writer of writers) await writer.close().catch(failed);
  // A ficha sai primeiro: se a pasta ficar presa, sem ficha ela não aparece como reunião.
  // Presa contra apagar, ela ainda pode aceitar escrita: vazia, também não é reunião.
  const meta = join(dir, meetingFiles.meta);
  await deps.files.removeFile(meta).catch((error: unknown) => {
    failed(error);
    return deps.files.writeText(meta, '').catch(failed);
  });
  await deps.files.removeFolder(dir).catch(failed);
}
