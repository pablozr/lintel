import { join } from 'node:path';
import { benchmarkSample } from '../domain/benchmark';
import { detectLeak, LEAK_SEARCH_SAMPLES, needsEchoCancel, referenceShiftMs } from '../domain/echo';
import { commitMessage, meetingFiles, MEETINGS_FOLDER, type MeetingMeta } from '../domain/meeting';
import { channelOf, diarizedTracks, meetingKey, renumberSpeakers, speakerId, type SpeakerTurn } from '../domain/speakers';
import {
  buildTranscript,
  planWindows,
  transcriptFiles,
  transcriptJson,
  transcriptMarkdown,
  type TranscribeCheckpoint,
  type TranscriptWindow,
} from '../domain/transcript';
import type { Track } from '../../../../shared/contracts';
import type { MeetingsDeps, TranscribeContext, TranscribeInput } from '../ports';
import { benchmarkWhisper } from './benchmark-whisper';

export const TRANSCRIBE_JOB = 'transcricao';

/**
 * A passada final de uma reunião, como job durável (ADR-0021). Sem fone, ou com o microfone
 * captando a chamada, o eco sai do microfone antes do VAD (ADR-0019). O VAD planeja as janelas uma
 * vez; depois cada janela transcrita vai para o checkpoint, e a retomada segue da primeira que falta.
 * Na primeira transcrição da máquina, um benchmark sobre a fala da própria reunião escolhe o modelo.
 * A trilha com várias vozes passa pela diarização (3b) ao mesmo tempo que o Whisper, cada trilha
 * no checkpoint quando termina.
 */
export async function transcribeMeeting(deps: MeetingsDeps, input: TranscribeInput, ctx: TranscribeContext): Promise<void> {
  const dir = join(input.projectDir, MEETINGS_FOLDER, input.meetingId);
  const meta = await deps.files.readMeta(dir);
  if (!meta) throw new Error(`Reunião não encontrada: ${input.meetingId}`);
  const micPath = join(dir, meetingFiles.track('mic'));
  const cleanMicPath = join(dir, meetingFiles.micWithoutEcho);
  const systemPath = join(dir, meetingFiles.track('sistema'));
  const pathOf = (track: Track) => (track === 'mic' && checkpoint.echo ? cleanMicPath : join(dir, meetingFiles.track(track)));
  const trackPath = (window: TranscriptWindow) => pathOf(window.track);

  let checkpoint: TranscribeCheckpoint = ctx.checkpoint ?? { stage: 'modelo', windows: null, words: [] };
  const download = (fraction: number) => ctx.save({ ...checkpoint, stage: 'modelo' }, fraction);
  // Sem benchmark ainda, o small vem primeiro: ele é o primeiro medido e o de reserva.
  let model = checkpoint.model ?? deps.benchmark.get()?.model;
  await deps.transcriber.prepare(model ?? 'small', download, ctx.signal);
  // Os modelos da diarização vêm junto: sem rede, a falha aparece antes de uma hora de Whisper.
  const denoise = deps.denoise();
  await deps.diarizer.prepare({ denoise }, download, ctx.signal);

  let windows = checkpoint.windows;
  if (!windows) {
    const tracks = await deps.files.audioTracks(dir);
    if (tracks.length === 0) throw new Error('O áudio desta reunião foi apagado: não há o que transcrever.');
    let echo = false;
    if (tracks.includes('mic') && tracks.includes('sistema')) {
      const check = detectLeak(
        await deps.files.readSamples(micPath, LEAK_SEARCH_SAMPLES),
        await deps.files.readSamples(systemPath, LEAK_SEARCH_SAMPLES),
      );
      echo = needsEchoCancel(meta.headphones, check);
      if (echo) {
        const progress = (fraction: number) => ctx.save({ ...checkpoint, stage: 'eco' }, fraction);
        progress(0);
        const files = { micPath, systemPath, outPath: cleanMicPath, shiftMs: referenceShiftMs(check) };
        await deps.echo.cancel(files, progress, ctx.signal);
      }
    }
    windows = [];
    for (const track of tracks) {
      const path = track === 'mic' && echo ? cleanMicPath : join(dir, meetingFiles.track(track));
      const speech = await deps.transcriber.speech(path, ctx.signal);
      windows.push(...planWindows(track, speech, meta.durationSec * 1000));
    }
    checkpoint = { stage: 'trechos', model, echo, windows, words: [] };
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

  // A diarização só precisa do VAD e do áudio: ela corre ao lado do Whisper, cada uma no seu
  // processo, e as duas gravam no mesmo checkpoint. Se uma falha, a outra para.
  const failed = new AbortController();
  const signal = AbortSignal.any([ctx.signal, failed.signal]);
  // O progresso anda pelo tempo de áudio, não pela contagem de janelas.
  const total = windows.reduce((sum, w) => sum + (w.endMs - w.startMs), 0) || 1;
  let done = windows.slice(0, checkpoint.words.length).reduce((sum, w) => sum + (w.endMs - w.startMs), 0);
  let failure: unknown = null;
  const fail = (error: unknown) => {
    failure ??= error;
    failed.abort(error);
    throw error;
  };
  const pending = diarizedTracks(meta.mode, tracksOf(windows)).filter((t) => !checkpoint.speakers?.[t]);
  const separating = separateSpeakers(deps, input, meta, windows, pending, pathOf, denoise, signal, (track, turns) => {
    checkpoint = { ...checkpoint, speakers: { ...checkpoint.speakers, [track]: turns } };
    ctx.save(checkpoint, done / total);
  }).catch(fail);
  separating.catch(() => {});
  try {
    for (let i = checkpoint.words.length; i < windows.length; i++) {
      const window = windows[i]!;
      const words = await deps.transcriber.transcribe(trackPath(window), window, { model }, signal).catch(fail);
      done += window.endMs - window.startMs;
      checkpoint = { ...checkpoint, stage: 'trechos', words: [...checkpoint.words, words] };
      ctx.save(checkpoint, done / total);
    }
    // O Whisper terminou antes: o que falta é só a separação de falantes.
    if (pending.some((t) => !checkpoint.speakers?.[t])) ctx.save({ ...checkpoint, stage: 'falantes' }, 1);
    await separating;
  } catch (error) {
    // A falha que parou a outra metade é a que conta, não o cancelamento que veio depois.
    throw failure ?? error;
  }

  const transcript = buildTranscript(model, meta.mode, windows, checkpoint.words, checkpoint.speakers);
  await deps.files.writeText(join(dir, transcriptFiles.json), transcriptJson(transcript));
  await deps.files.writeText(join(dir, transcriptFiles.markdown), transcriptMarkdown(meta.id, transcript));
  await deps.git.commit(input.projectDir, [`${MEETINGS_FOLDER}/${meta.id}`], commitMessage.transcribe(meta.id));
  const count = transcript.segments.length;
  deps.notify(
    'Transcrição pronta',
    count ? `A reunião ${meta.id} tem ${count} ${count === 1 ? 'fala' : 'falas'}.` : `Nenhuma fala detectada na reunião ${meta.id}.`,
  );
}

const tracksOf = (windows: readonly TranscriptWindow[]) => [...new Set(windows.map((w) => w.track))];

/** Diariza as trilhas pedidas, uma por vez, e entrega os turnos de cada uma ao terminar. */
async function separateSpeakers(
  deps: MeetingsDeps,
  input: TranscribeInput,
  meta: MeetingMeta,
  windows: readonly TranscriptWindow[],
  tracks: readonly Track[],
  pathOf: (track: Track) => string,
  denoise: boolean,
  signal: AbortSignal,
  onDone: (track: Track, turns: SpeakerTurn[]) => void,
): Promise<void> {
  const key = meetingKey(input.projectDir, meta.id);
  for (const track of tracks) {
    const speech = windows.filter((w) => w.track === track).flatMap((w) => w.speech ?? [w]);
    const speakers = meta.speakers?.[track];
    const result = renumberSpeakers(await deps.diarizer.diarize(pathOf(track), { speech, denoise, ...(speakers ? { speakers } : {}) }, signal));
    // Os centroides vão direto para o vozes.sqlite: nunca para o checkpoint nem para a pasta (ADR-0018).
    const clusters = Object.entries(result.centroids).map(([n, centroid]) => ({
      speaker: speakerId(track, Number(n)),
      channel: channelOf(track),
      centroid,
    }));
    const others = deps.voices.clusters(key).filter((c) => !c.speaker.startsWith(`${track}:`));
    deps.voices.saveClusters(key, [...others, ...clusters]);
    onDone(track, result.turns);
  }
}
