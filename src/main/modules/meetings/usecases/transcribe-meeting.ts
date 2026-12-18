import { join } from 'node:path';
import { benchmarkSample } from '../domain/benchmark';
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
import { benchmarkWhisper } from './benchmark-whisper';

export const TRANSCRIBE_JOB = 'transcricao';

/**
 * A passada final de uma reunião, como job durável (ADR-0021). O VAD planeja as janelas uma vez;
 * depois cada janela transcrita vai para o checkpoint, e a retomada segue da primeira que falta.
 * Na primeira transcrição da máquina, um benchmark sobre a fala da própria reunião escolhe o modelo.
 */
export async function transcribeMeeting(deps: MeetingsDeps, input: TranscribeInput, ctx: TranscribeContext): Promise<void> {
  const dir = join(input.projectDir, MEETINGS_FOLDER, input.meetingId);
  const meta = await deps.files.readMeta(dir);
  if (!meta) throw new Error(`Reunião não encontrada: ${input.meetingId}`);
  const trackPath = (window: TranscriptWindow) => join(dir, meetingFiles.track(window.track));

  let checkpoint: TranscribeCheckpoint = ctx.checkpoint ?? { stage: 'modelo', windows: null, words: [] };
  const download = (fraction: number) => ctx.save({ ...checkpoint, stage: 'modelo' }, fraction);
  // Sem benchmark ainda, o small vem primeiro: ele é o primeiro medido e o de reserva.
  let model = checkpoint.model ?? deps.benchmark.get()?.model;
  await deps.transcriber.prepare(model ?? 'small', download, ctx.signal);

  let windows = checkpoint.windows;
  if (!windows) {
    const tracks = await deps.files.audioTracks(dir);
    if (tracks.length === 0) throw new Error('O áudio desta reunião foi apagado: não há o que transcrever.');
    windows = [];
    for (const track of tracks) {
      const speech = await deps.transcriber.speech(join(dir, meetingFiles.track(track)), ctx.signal);
      windows.push(...planWindows(track, speech, meta.durationSec * 1000));
    }
    checkpoint = { stage: 'trechos', model, windows, words: [] };
    ctx.save(checkpoint, 0);
  }

  if (!model) {
    ctx.save({ ...checkpoint, stage: 'medindo' }, 0);
    const sample = benchmarkSample(windows);
    // Pouca fala para medir: esta vai no small, e a próxima reunião mede.
    if (!sample) model = 'small';
    else {
      const result = await benchmarkWhisper(
        deps,
        { wavPath: trackPath(sample), sample, now: deps.clock.now().toISOString() },
        { signal: ctx.signal, onDownload: (_model, fraction) => download(fraction) },
      );
      deps.benchmark.set(result);
      model = result.model;
    }
    checkpoint = { ...checkpoint, stage: 'trechos', model };
    ctx.save(checkpoint, 0);
  }

  // O progresso anda pelo tempo de áudio, não pela contagem de janelas.
  const total = windows.reduce((sum, w) => sum + (w.endMs - w.startMs), 0) || 1;
  let done = windows.slice(0, checkpoint.words.length).reduce((sum, w) => sum + (w.endMs - w.startMs), 0);
  for (let i = checkpoint.words.length; i < windows.length; i++) {
    const window = windows[i]!;
    const words = await deps.transcriber.transcribe(trackPath(window), window, { model }, ctx.signal);
    done += window.endMs - window.startMs;
    checkpoint = { ...checkpoint, stage: 'trechos', words: [...checkpoint.words, words] };
    ctx.save(checkpoint, done / total);
  }

  const transcript = buildTranscript(model, meta.mode, windows, checkpoint.words);
  await deps.files.writeText(join(dir, transcriptFiles.json), transcriptJson(transcript));
  await deps.files.writeText(join(dir, transcriptFiles.markdown), transcriptMarkdown(meta.id, transcript));
  await deps.git.commit(input.projectDir, [`${MEETINGS_FOLDER}/${meta.id}`], commitMessage.transcribe(meta.id));
  const count = transcript.segments.length;
  deps.notify(
    'Transcrição pronta',
    count ? `A reunião ${meta.id} tem ${count} ${count === 1 ? 'fala' : 'falas'}.` : `Nenhuma fala detectada na reunião ${meta.id}.`,
  );
}
