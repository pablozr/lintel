import { join } from 'node:path';
import { benchmarkSample, FINAL_MODEL } from '../domain/benchmark';
import { planWork } from '../domain/machine';
import { carryNames, correctionsFile, correctionsJson, readCorrections, reapplyCorrections } from '../domain/corrections';
import { needsEchoCancel, referenceShiftMs, type LeakCheck } from '../domain/echo';
import { commitMessage, meetingFiles, MEETINGS_FOLDER, type MeetingMeta } from '../domain/meeting';
import type { Span } from '../domain/span';
import { channelOf, diarizedTracks, meetingKey, renumberSpeakers, speakerId, type SpeakerTurn } from '../domain/speakers';
import {
  buildTranscript,
  planWindows,
  readTranscriptJson,
  transcriptFiles,
  transcriptJson,
  transcriptMarkdown,
  type TranscribeCheckpoint,
  type TranscriptWindow,
} from '../domain/transcript';
import type { Track } from '../../../../shared/contracts';
import type { DiarizationSession, MeetingsDeps, TranscribeContext, TranscribeInput, TranscriptionSession } from '../ports';
import { benchmarkWhisper } from './benchmark-whisper';
import { probeEcho } from './probe-echo';

export const TRANSCRIBE_JOB = 'transcricao';

/**
 * A passada final de uma reunião, como job durável (ADR-0021). Sem fone, ou com o microfone
 * captando a chamada, o eco sai do microfone antes do VAD dele (ADR-0019); enquanto isso a chamada,
 * que não depende do eco, já vai para a transcrição. O VAD planeja as janelas de cada trilha uma vez;
 * depois cada janela transcrita vai para o checkpoint, e a retomada segue da primeira que falta.
 * O Parakeet transcreve (ADR-0026); na primeira transcrição da máquina, um benchmark sobre a fala
 * da própria reunião decide se o ao vivo liga.
 * A trilha com várias vozes passa pela diarização (3b) ao mesmo tempo que a transcrição, cada trilha
 * no checkpoint quando termina.
 */
export async function transcribeMeeting(deps: MeetingsDeps, input: TranscribeInput, ctx: TranscribeContext): Promise<void> {
  const dir = join(input.projectDir, MEETINGS_FOLDER, input.meetingId);
  const meta = await deps.files.readMeta(dir);
  if (!meta || meta.id !== input.meetingId) throw new Error(`Reunião não encontrada: ${input.meetingId}`);
  const micPath = join(dir, meetingFiles.track('mic'));
  const cleanMicPath = join(dir, meetingFiles.micWithoutEcho);
  const systemPath = join(dir, meetingFiles.track('sistema'));
  const pathOf = (track: Track) => (track === 'mic' && checkpoint.echo ? cleanMicPath : join(dir, meetingFiles.track(track)));
  const trackPath = (window: TranscriptWindow) => pathOf(window.track);

  let checkpoint: TranscribeCheckpoint = ctx.checkpoint ?? { stage: 'modelo', windows: null, words: [] };

  // Uma passada que começou com um modelo do Whisper termina com ele (ADR-0026).
  const model = checkpoint.model ?? FINAL_MODEL;
  const denoise = deps.denoise();

  // O eco, a transcrição e a diarização correm lado a lado, cada um no seu processo, e gravam no mesmo
  // checkpoint. Se um falha, os outros param.
  const failed = new AbortController();
  const signal = AbortSignal.any([ctx.signal, failed.signal]);
  const download = (fraction: number) => {
    if (!signal.aborted) ctx.save({ ...checkpoint, stage: 'modelo' }, fraction);
  };
  let failure: unknown = null;
  const fail = (error: unknown) => {
    failure ??= error;
    failed.abort(error);
    throw error;
  };
  let session: TranscriptionSession | undefined;
  let speakersSession: DiarizationSession | undefined;
  try {
    // Quantas threads cada etapa usa, e se a diarização corre ao lado ou espera (ADR-0027).
    const readPlan = async () => planWork(await deps.machine(), deps.benchmark.get());
    const planning = deps.benchmark.get() ? readPlan() : null;
    planning?.catch(() => {});
    const vocabulary = await deps.vocabulary(input.projectDir);
    const openSessions = () => {
      session = deps.transcriber.openSession?.({ model, vocabulary }, signal);
      speakersSession = deps.diarizer.openSession?.(signal);
    };
    // Os motores abrem já, enquanto o VAD planeja e a máquina é lida: contar os núcleos leva perto de 2 s
    // na primeira vez, e as threads só importam na primeira janela. Na primeira transcrição da máquina, só depois do
    // benchmark, que mede sem nada ao lado e decide as threads.
    if (planning) openSessions();

    // O Silero basta para planejar as janelas. Em uma instalação nova, aproveita
    // o download dos modelos maiores sem iniciar a inferência antes de tê-los.
    const needsPlanning = !checkpoint.windows && model === FINAL_MODEL;
    let overlapDownload = false;
    if (needsPlanning && deps.transcriber.prepareVad) {
      await deps.transcriber.prepareVad(signal);
      overlapDownload = true;
    }
    let preparing = true;
    const prepareModels = async () => {
      await deps.transcriber.prepare(model, download, signal);
      await deps.diarizer.prepare({ denoise }, download, signal);
      preparing = false;
    };
    if (!overlapDownload) await prepareModels();
    const leak = () => probeEcho(deps.files, micPath, systemPath, signal);
    const plan = async (track: Track) => planWindows(track, await deps.transcriber.speech(pathOf(track), signal), meta.durationSec * 1000);
    // A barra só mostra o eco enquanto a transcrição não tem janela para transcrever.
    let waitingEcho = true;
    const cleanMic = async (check: LeakCheck | null) => {
      const progress = (fraction: number) => {
        if (waitingEcho && !preparing) ctx.save({ ...checkpoint, stage: 'eco' }, fraction);
      };
      progress(0);
      await deps.echo.cancel({ micPath, systemPath, outPath: cleanMicPath, shiftMs: referenceShiftMs(check) }, progress, signal);
      return plan('mic');
    };

    let windows: TranscriptWindow[];
    // As janelas do microfone que ainda espera o eco sair.
    let lateMic: Promise<TranscriptWindow[]> | null = null;
    if (checkpoint.windows) {
      windows = checkpoint.windows;
      // Parou com o eco no meio: ele recomeça, e a chamada segue de onde estava.
      if (checkpoint.micPending) lateMic = cleanMic(await leak()).catch(fail);
    } else {
      const tracks = await deps.files.audioTracks(dir);
      if (tracks.length === 0) throw new Error('O áudio desta reunião foi apagado: não há o que transcrever.');
      let ready = tracks;
      if (tracks.includes('mic') && tracks.includes('sistema')) {
        const check = await leak();
        if (needsEchoCancel(meta.headphones, check)) {
          checkpoint = { ...checkpoint, echo: true };
          lateMic = cleanMic(check).catch(fail);
          // O VAD da chamada pode falhar antes de juntarmos a promessa do microfone.
          lateMic.catch(() => {});
          ready = tracks.filter((t) => t !== 'mic');
        }
      }
      const models = overlapDownload ? prepareModels() : undefined;
      const [plans] = await Promise.all([Promise.all(ready.map(plan)), models]);
      windows = plans.flat();
      checkpoint = { stage: 'trechos', model, echo: Boolean(checkpoint.echo), windows, words: [], micPending: lateMic !== null };
      ctx.save(checkpoint, 0);
    }

    // O progresso anda pelo tempo de áudio, não pela contagem de janelas. Do microfone que ainda
    // não tem janelas, conta a reunião inteira.
    const length = (list: readonly TranscriptWindow[]) => list.reduce((sum, w) => sum + (w.endMs - w.startMs), 0);
    const total = () => length(windows) + (micJoined ? meta.durationSec * 1000 : 0) || 1;
    let done = length(windows.slice(0, checkpoint.words.length));
    // As janelas do microfone entram no fim do plano quando o eco termina, no meio da transcrição da chamada.
    let micJoined: Promise<void> | null =
      lateMic?.then((mic) => {
        micJoined = null;
        windows = [...windows, ...mic];
        checkpoint = { ...checkpoint, windows, micPending: false };
        ctx.save(checkpoint, done / total());
      }) ?? null;
    micJoined?.catch(() => {});

    // Na primeira transcrição da máquina, o benchmark decide se o ao vivo liga. Ele mede sem o eco
    // ao lado, e sobre as duas trilhas. Com pouca fala, a próxima reunião mede.
    if (!deps.benchmark.get()) await micJoined;
    const sample = deps.benchmark.get() ? null : benchmarkSample(windows);
    if (sample) {
      ctx.save({ ...checkpoint, stage: 'medindo' }, 0);
      const result = await benchmarkWhisper(
        deps,
        { wavPath: trackPath(sample), sample, now: deps.clock.now().toISOString() },
        { signal, onDownload: (_model, fraction) => download(fraction) },
      );
      deps.benchmark.set(result);
      ctx.save({ ...checkpoint, stage: 'trechos' }, 0);
    }

    if (!planning) openSessions();
    const work = await (planning ?? readPlan());

    // O microfone que espera o eco fica por último, para a diarização da outra trilha não esperar.
    const micLate = micJoined !== null;
    const pending = diarizedTracks(meta.mode, micLate ? [...tracksOf(windows), 'mic'] : tracksOf(windows))
      .filter((t) => !checkpoint.speakers?.[t])
      .sort((a, b) => Number(micLate && a === 'mic') - Number(micLate && b === 'mic'));
    const speechOf = (track: Track) => windows.filter((w) => w.track === track).flatMap((w) => w.speech ?? [w]);
    const readyOf = (track: Track) => (track === 'mic' ? micJoined : null);
    const separate = () => {
      const running = separateSpeakers(deps, speakersSession, input, meta, pending, readyOf, speechOf, pathOf, { denoise, threads: work.diarizeThreads }, signal, (track, turns) => {
        checkpoint = { ...checkpoint, speakers: { ...checkpoint.speakers, [track]: turns } };
        ctx.save(checkpoint, done / total());
      }).catch(fail);
      running.catch(() => {});
      return running;
    };
    // Na máquina fraca, a diarização só começa quando a transcrição termina.
    const separating = work.parallel ? separate() : null;

    const options = { model, threads: work.transcribeThreads, vocabulary };
    try {
      for (let i = checkpoint.words.length; ; i++) {
        if (i >= windows.length && micJoined) {
          waitingEcho = true;
          await micJoined;
        }
        const window = windows[i];
        if (!window) break;
        waitingEcho = false;
        const path = trackPath(window);
        const speech = window.speech ?? [];
        const transcription = session
          ? session.transcribe(path, window, speech, work.transcribeThreads)
          : deps.transcriber.transcribe(path, window, { ...options, speech }, signal);
        const words = await transcription.catch(fail);
        done += window.endMs - window.startMs;
        checkpoint = { ...checkpoint, stage: 'trechos', words: [...checkpoint.words, words] };
        ctx.save(checkpoint, done / total());
      }
    } finally {
      await session?.close();
    }
    // A transcrição terminou antes: o que falta é só a separação de falantes.
    if (pending.some((t) => !checkpoint.speakers?.[t])) ctx.save({ ...checkpoint, stage: 'falantes' }, 1);
    await (separating ?? separate());
    await speakersSession?.close();

    const built = buildTranscript(model, meta.mode, windows, checkpoint.words, checkpoint.speakers);
    const [before, saved] = await Promise.all([
      deps.files.readText(join(dir, transcriptFiles.json)),
      deps.files.readText(join(dir, correctionsFile)),
    ]);
    const corrections = readCorrections(saved);
    const previous = before === null ? null : readTranscriptJson(before);
    const fixed = reapplyCorrections(built, corrections ?? [], previous);
    const { lostSpeakers } = fixed;
    const transcript = { ...fixed.transcript, names: carryNames(built, corrections ?? [], previous) };
    if (corrections?.length) await deps.files.writeText(join(dir, correctionsFile), correctionsJson(fixed.corrections));
    await deps.files.writeText(join(dir, transcriptFiles.json), transcriptJson(transcript));
    await deps.files.writeText(join(dir, transcriptFiles.markdown), transcriptMarkdown(meta.id, transcript));
    await deps.git.commit(input.projectDir, [`${MEETINGS_FOLDER}/${meta.id}`], commitMessage.transcribe(meta.id));
    const count = transcript.segments.length;
    const warnings = [
      corrections ? '' : ` O arquivo ${correctionsFile} está estragado, e as correções não entraram.`,
      lostSpeakers ? ` Confira quem falou: ${lostSpeakers} ${lostSpeakers === 1 ? 'troca de falante não coube' : 'trocas de falante não couberam'}.` : '',
    ].join('');
    deps.notify(
      'Transcrição pronta',
      (count ? `A reunião ${meta.id} tem ${count} ${count === 1 ? 'fala' : 'falas'}.` : `Nenhuma fala detectada na reunião ${meta.id}.`) + warnings,
    );
  } catch (error) {
    // O que ainda corre ao lado para junto; e a falha que parou os outros é a que conta, não o
    // cancelamento que veio depois.
    failed.abort(error);
    throw failure ?? error;
  }
}

const tracksOf = (windows: readonly TranscriptWindow[]) => [...new Set(windows.map((w) => w.track))];

/** Diariza as trilhas pedidas, uma por vez, e entrega os turnos de cada uma ao terminar. */
async function separateSpeakers(
  deps: MeetingsDeps,
  session: DiarizationSession | undefined,
  input: TranscribeInput,
  meta: MeetingMeta,
  tracks: readonly Track[],
  readyOf: (track: Track) => Promise<void> | null,
  speechOf: (track: Track) => Span[],
  pathOf: (track: Track) => string,
  options: { denoise: boolean; threads: number },
  signal: AbortSignal,
  onDone: (track: Track, turns: SpeakerTurn[]) => void,
): Promise<void> {
  const key = meetingKey(input.projectDir, meta.id);
  for (const track of tracks) {
    const ready = readyOf(track);
    if (ready) await ready;
    const speech = speechOf(track);
    // O microfone saiu do eco sem fala: não há quem separar.
    if (speech.length === 0) continue;
    const speakers = meta.speakers?.[track];
    const request = { speech, ...options, ...(speakers ? { speakers } : {}) };
    const diarization = session ? session.diarize(pathOf(track), request) : deps.diarizer.diarize(pathOf(track), request, signal);
    const result = renumberSpeakers(await diarization);
    // Os centroides vão direto para o vozes.sqlite: nunca para o checkpoint nem para a pasta (ADR-0018).
    const clusters = Object.entries(result.centroids).map(([n, centroid]) => ({
      speaker: speakerId(track, Number(n)),
      channel: channelOf(track),
      model: deps.diarizer.model,
      centroid,
    }));
    const others = deps.voices.clusters(key).filter((c) => !c.speaker.startsWith(`${track}:`));
    deps.voices.saveClusters(key, [...others, ...clusters]);
    onDone(track, result.turns);
  }
}
