import type { AudioChunk, DraftLine, Track } from '../../../../shared/contracts';
import { LiveLines } from '../domain/live-lines';
import type { ActiveRecording, LiveCaptions, LiveDraft, MeetingsDeps } from '../ports';
import { draftLiveTranscript, recordedMs } from './draft-live-transcript';

/** O motor atrasado mais que isto não alcança mais a conversa: sai, e dá lugar à reserva. */
export const LIVE_BEHIND_MS = 15_000;

/**
 * Começa o texto ao vivo (ADR-0050). Null se o motor ainda não está nesta máquina ou não abriu. Ele é
 * opcional: nada aqui impede a gravação.
 */
export async function openCaptions(deps: MeetingsDeps, tracks: readonly Track[], separate: boolean): Promise<LiveCaptions | null> {
  try {
    if ((await deps.live.missing()) > 0) return null;
    const lines = new LiveLines();
    const captions: LiveCaptions = { lines, separate, failed: false, session: null! };
    captions.session = deps.live.open(separate ? tracks : ['mic'], {
      heard: (track, events) => {
        // O que o processo ainda respondeu da chamada depois do vazamento repetiria o microfone.
        if (track === 'mic' || captions.separate) lines.hear(track, captions.separate ? track : null, events);
      },
      failed: (error) => {
        console.error(error.message);
        captions.failed = true;
      },
    });
    return captions;
  } catch (error) {
    console.error('O texto ao vivo não abriu:', error);
    return null;
  }
}

/** A reserva: o rascunho do Whisper, só onde o benchmark disse que a máquina aguenta (ADR-0009). */
export function whisperDraft(deps: MeetingsDeps, startMs: number): LiveDraft | null {
  return deps.benchmark.get()?.live ? { startMs, levels: [], busy: false, lines: [], count: 0, controller: new AbortController() } : null;
}

/** Entrega o pedaço ao motor e devolve as linhas que mudaram desde o último. */
export function draftLive(deps: MeetingsDeps, recording: ActiveRecording, chunk: AudioChunk): DraftLine[] {
  const { captions } = recording;
  if (!captions) return draftLiveTranscript(deps, recording, chunk);
  if (captions.failed || captions.session.behindMs() > LIVE_BEHIND_MS) return fallBack(deps, recording, captions);

  // O microfone capta a chamada: as duas trilhas repetiriam cada fala. Segue só ele, e a fala
  // seguinte abre outra linha, sem falante.
  if (captions.separate && recording.leak.found) {
    captions.lines.drop('mic');
    captions.lines.drop('sistema');
    captions.separate = false;
  }
  push(captions, chunk);
  return captions.lines.take();
}

/** O motor conta o tempo pelo que ouve: sem o pedaço que o disco recusou, as falas seguintes se atrasariam. */
export function hearLost({ captions }: ActiveRecording, chunk: AudioChunk): void {
  if (captions && !captions.failed) push(captions, chunk);
}

function push(captions: LiveCaptions, chunk: AudioChunk): void {
  captions.session.push('mic', new Int16Array(chunk.mic));
  if (captions.separate && chunk.sistema) captions.session.push('sistema', new Int16Array(chunk.sistema));
}

/** O que já está na tela fica, sem os palpites, e a reserva continua do ponto em que a gravação está. */
function fallBack(deps: MeetingsDeps, recording: ActiveRecording, captions: LiveCaptions): DraftLine[] {
  captions.session.close();
  recording.captions = null;
  recording.live = whisperDraft(deps, recordedMs(recording));
  captions.lines.drop('mic');
  captions.lines.drop('sistema');
  return captions.lines.take();
}
