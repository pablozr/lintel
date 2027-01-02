import { join } from 'node:path';
import type { AudioChunk, DraftLine, Track } from '../../../../shared/contracts';
import { FRAME_MS, frameLevels } from '../domain/echo';
import { DRAFT_BEHIND_MS, DRAFT_MAX_MS, draftCut, LIVE_MODEL } from '../domain/live-draft';
import { meetingFiles } from '../domain/meeting';
import { joinWords, type Span } from '../domain/span';
import type { ActiveRecording, LiveDraft, MeetingsDeps } from '../ports';

const BYTES_PER_MS = 32;

/** Até onde vai a trilha do microfone, em quadros inteiros. */
export function recordedMs(recording: ActiveRecording): number {
  return Math.floor((recording.writers.mic?.dataBytes ?? 0) / BYTES_PER_MS / FRAME_MS) * FRAME_MS;
}

/**
 * A reserva do texto ao vivo (ADR-0009, ADR-0050): a cada pedaço gravado, vê se já dá um trecho de 5 a 10 s e, se
 * o Whisper estiver livre, manda o small transcrever em segundo plano direto dos WAVs. Devolve as
 * falas que ficaram prontas desde a última chamada. Um erro desliga o rascunho e a gravação segue.
 */
export function draftLiveTranscript(deps: MeetingsDeps, recording: ActiveRecording, chunk: AudioChunk): DraftLine[] {
  const live = recording.live;
  if (!live) return [];
  const mic = frameLevels(new Int16Array(chunk.mic));
  const system = chunk.sistema ? frameLevels(new Int16Array(chunk.sistema)) : null;
  // O silêncio que entrou no lugar dos pedaços perdidos também conta: o trecho é lido do arquivo.
  const before = recordedMs(recording) - mic.length * FRAME_MS;
  while (live.startMs + live.levels.length * FRAME_MS < before) live.levels.push(-Infinity);
  for (let f = 0; f < mic.length; f++) live.levels.push(Math.max(mic[f]!, system?.[f] ?? -Infinity));

  if (!live.busy) {
    // A máquina ficou para trás (o pedaço anterior demorou): pula para os últimos 10 s.
    const pending = live.levels.length * FRAME_MS;
    if (pending > DRAFT_BEHIND_MS) skip(live, pending - DRAFT_MAX_MS);
    const cut = draftCut(live.levels);
    if (cut !== null) {
      const span = { startMs: live.startMs, endMs: live.startMs + cut };
      skip(live, cut);
      live.busy = true;
      void transcribePiece(deps, recording, live, span).finally(() => (live.busy = false));
    }
  }
  return live.lines.splice(0);
}

function skip(live: LiveDraft, ms: number): void {
  live.startMs += ms;
  live.levels.splice(0, ms / FRAME_MS);
}

async function transcribePiece(deps: MeetingsDeps, recording: ActiveRecording, live: LiveDraft, span: Span): Promise<void> {
  // De fone e sem vazamento, cada trilha tem um falante. Senão o microfone pega todo mundo e vai sozinho.
  const separate = recording.meta.headphones && !!recording.writers.sistema && !recording.leak.found;
  const tracks: Track[] = separate ? ['mic', 'sistema'] : ['mic'];
  try {
    const lines: DraftLine[] = [];
    for (const track of tracks) {
      const path = join(recording.dir, meetingFiles.track(track));
      const words = await deps.transcriber.transcribe(path, span, { model: LIVE_MODEL }, live.controller.signal);
      const text = joinWords(words);
      if (text) lines.push({ id: `whisper-${++live.count}`, track: separate ? track : null, at: words[0]!.startMs / 1000, text, partial: '' });
    }
    live.lines.push(...lines.sort((a, b) => a.at - b.at));
  } catch {
    if (live.controller.signal.aborted) return;
    // Sem o modelo ou sem o whisper.cpp: o rascunho é opcional, a passada final mostra o erro.
    recording.live = null;
  }
}
