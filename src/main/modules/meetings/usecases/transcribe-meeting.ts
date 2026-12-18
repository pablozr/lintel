import { join } from 'node:path';
import { commitMessage, meetingFiles, MEETINGS_FOLDER } from '../domain/meeting';
import {
  buildTranscript,
  planWindows,
  transcriptFiles,
  transcriptJson,
  transcriptMarkdown,
  type TranscribeCheckpoint,
  type TranscriptWindow,
} from '../domain/transcript';
import type { MeetingsDeps, TranscribeContext, TranscribeInput } from '../ports';

export const TRANSCRIBE_JOB = 'transcricao';

/**
 * A passada final de uma reunião, como job durável (ADR-0021). O VAD planeja as janelas uma vez;
 * depois cada janela transcrita vai para o checkpoint, e a retomada segue da primeira que falta.
 */
export async function transcribeMeeting(deps: MeetingsDeps, input: TranscribeInput, ctx: TranscribeContext): Promise<void> {
  const dir = join(input.projectDir, MEETINGS_FOLDER, input.meetingId);
  const meta = await deps.files.readMeta(dir);
  if (!meta) throw new Error(`Reunião não encontrada: ${input.meetingId}`);
  const trackPath = (window: TranscriptWindow) => join(dir, meetingFiles.track(window.track));

  let checkpoint: TranscribeCheckpoint = ctx.checkpoint ?? { stage: 'modelo', windows: null, words: [] };
  await deps.transcriber.prepare(input.model, (fraction) => ctx.save({ ...checkpoint, stage: 'modelo' }, fraction), ctx.signal);

  let windows = checkpoint.windows;
  if (!windows) {
    const tracks = await deps.files.audioTracks(dir);
    if (tracks.length === 0) throw new Error('O áudio desta reunião foi apagado: não há o que transcrever.');
    windows = [];
    for (const track of tracks) {
      const speech = await deps.transcriber.speech(join(dir, meetingFiles.track(track)), ctx.signal);
      windows.push(...planWindows(track, speech, meta.durationSec * 1000));
    }
    checkpoint = { stage: 'trechos', windows, words: [] };
    ctx.save(checkpoint, 0);
  }

  // O progresso anda pelo tempo de áudio, não pela contagem de janelas.
  const total = windows.reduce((sum, w) => sum + (w.endMs - w.startMs), 0) || 1;
  let done = windows.slice(0, checkpoint.words.length).reduce((sum, w) => sum + (w.endMs - w.startMs), 0);
  for (let i = checkpoint.words.length; i < windows.length; i++) {
    const window = windows[i]!;
    const words = await deps.transcriber.transcribe(trackPath(window), window, { model: input.model }, ctx.signal);
    done += window.endMs - window.startMs;
    checkpoint = { stage: 'trechos', windows, words: [...checkpoint.words, words] };
    ctx.save(checkpoint, done / total);
  }

  const transcript = buildTranscript(input.model, meta.mode, windows, checkpoint.words);
  await deps.files.writeText(join(dir, transcriptFiles.json), transcriptJson(transcript));
  await deps.files.writeText(join(dir, transcriptFiles.markdown), transcriptMarkdown(meta.id, transcript));
  await deps.git.commit(input.projectDir, [`${MEETINGS_FOLDER}/${meta.id}`], commitMessage.transcribe(meta.id));
  const count = transcript.segments.length;
  deps.notify(
    'Transcrição pronta',
    count ? `A reunião ${meta.id} tem ${count} ${count === 1 ? 'fala' : 'falas'}.` : `Nenhuma fala detectada na reunião ${meta.id}.`,
  );
}
