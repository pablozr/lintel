import type { AudioChunk, AudioChunkAck, Track } from '../../../../shared/contracts';
import { detectLeak, hasSound, LEAK_PROBE_SAMPLES } from '../domain/echo';
import type { ActiveRecording, MeetingsDeps, TrackWriter } from '../ports';
import { draftLive, hearLost } from './live-captions';

/** De quantos em quantos pedaços o `captura.json` é regravado durante a gravação. */
const CAPTURE_EVERY = 30;
/** O que o silêncio deixa livre: uns 4 min das duas trilhas, e a ficha e o banco, que usam o mesmo disco. */
const SILENCE_RESERVE = 16 << 20;

/**
 * Acrescenta um pedaço às trilhas. O cabeçalho do WAV é atualizado junto, então uma queda perde só
 * o pedaço em curso. De fone, a resposta avisa quando o microfone está captando a chamada; com o
 * ao vivo ligado, ela traz as falas novas ou alteradas do rascunho.
 */
export async function appendAudioChunk(deps: MeetingsDeps, chunk: AudioChunk): Promise<AudioChunkAck> {
  const recording = deps.recordings.get(chunk.meetingId);
  if (!recording || recording.stopping) throw new Error(`Nenhuma gravação em andamento com o id ${chunk.meetingId}.`);
  await fillGaps(deps, recording, chunk);
  // A falha de uma trilha não pode tirar o pedaço da outra. Uma por vez: juntas, disputariam o fim do disco.
  const errors: unknown[] = [];
  const failed = (error: unknown) => void errors.push(error);
  await recording.writers.mic?.append(new Uint8Array(chunk.mic)).catch(failed);
  if (chunk.sistema) await recording.writers.sistema?.append(new Uint8Array(chunk.sistema)).catch(failed);
  if (!errors.length) {
    recording.capture.push({ sample: chunk.sampleIndex, perfNow: chunk.perfNow });
    if (recording.capture.length % CAPTURE_EVERY === 0) await deps.files.writeCapture(recording.dir, recording.capture).catch(failed);
  }
  if (errors.length) {
    try {
      hearLost(recording, chunk);
    } catch (error) {
      console.error('O texto ao vivo não ouviu um pedaço:', error);
    }
    throw errors[0];
  }
  return { leak: listenForLeak(recording.leak, chunk), draft: draftLive(deps, recording, chunk) };
}

/**
 * Põe silêncio no lugar dos pedaços perdidos, para as trilhas voltarem ao relógio comum (ADR-0019). É uma
 * decisão só: com silêncio em uma e não na outra, duas trilhas que perderam o mesmo tempo sairiam do passo.
 * Sem espaço para todas e para os pedaços que chegaram, a lacuna espera: o áudio vale mais que a posição dele.
 */
async function fillGaps(deps: MeetingsDeps, { dir, writers }: ActiveRecording, chunk: AudioChunk): Promise<void> {
  const tracks = Object.entries(writers) as [Track, TrackWriter][];
  const missing = tracks.reduce((sum, [, writer]) => sum + writer.missingBytes, 0);
  if (!missing) return;
  // A que mais perdeu vai primeiro: se o disco ainda a recusa, a outra nem é tocada.
  tracks.sort(([, a], [, b]) => b.missingBytes - a.missingBytes);
  const undo: (() => Promise<void>)[] = [];
  try {
    if (((await deps.files.freeBytes(dir)) ?? 0) < missing + SILENCE_RESERVE) return;
    for (const [track, writer] of tracks) undo.push(await writer.fillGap(chunk[track]?.byteLength ?? 0));
  } catch {
    for (const back of undo) await back();
  }
}

/** Junta a janela a partir do primeiro som da chamada e mede o vazamento uma vez (ADR-0019). */
function listenForLeak(probe: ActiveRecording['leak'], chunk: AudioChunk): boolean {
  if (!probe.listening || !chunk.sistema) return probe.found;
  const system = new Int16Array(chunk.sistema);
  if (probe.samples === 0 && !hasSound(system)) return false;
  probe.mic.push(new Int16Array(chunk.mic));
  probe.system.push(system);
  probe.samples += system.length;
  if (probe.samples < LEAK_PROBE_SAMPLES) return false;
  const check = detectLeak(concat(probe.mic), concat(probe.system));
  probe.mic = [];
  probe.system = [];
  probe.samples = 0;
  // Som da chamada de menos na janela, como uma notificação: escuta de novo no próximo som.
  if (!check) return false;
  probe.listening = false;
  probe.found = check.leak;
  return probe.found;
}

function concat(parts: Int16Array[]): Int16Array {
  const out = new Int16Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
