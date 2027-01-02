import { join } from 'node:path';
import type { MeetingTranscript, NameSpeakersInput } from '../../../../shared/contracts';
import { assertMeetingId, commitMessage, MEETINGS_FOLDER } from '../domain/meeting';
import { blendCentroid, cosine, meetingKey, sameName, VOICE_THRESHOLDS } from '../domain/speakers';
import { readTranscriptJson, transcriptFiles, transcriptSpeakers } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';
import { oneAtATime, onlyCommitFailed } from './correction-files';
import { readTranscript } from './read-transcript';
import { saveJson, saveMarkdown } from './transcript-pair';

/**
 * Dá nome aos falantes da diarização: reescreve a transcrição com os nomes e faz o commit. A voz
 * de quem ganhou nome vai para o `vozes.sqlite` (ADR-0015): pessoa nova no canal, a voz é salva;
 * pessoa conhecida, o centroide só se mexe se a voz passou do limiar alto, para um nome errado
 * na faixa de dúvida não estragar a voz salva (ADR-0019). Voz salva e cluster de modelos de embedding
 * diferentes não se comparam: a voz é trocada se o cluster é do modelo atual, e fica como está se é
 * de uma reunião transcrita antes da troca (ADR-0028).
 */
export function nameSpeakers(deps: MeetingsDeps, input: NameSpeakersInput): Promise<MeetingTranscript> {
  return oneAtATime(deps, input.projectId, input.meetingId, async () => {
    assertMeetingId(input.meetingId);
    const projectDir = deps.projectDir(input.projectId);
    const dir = join(projectDir, MEETINGS_FOLDER, input.meetingId);
    const text = await deps.files.readText(join(dir, transcriptFiles.json));
    const transcript = text === null ? null : readTranscriptJson(text);
    if (!transcript) throw new Error('Esta reunião ainda não tem transcrição.');

    const nameable = new Set(transcriptSpeakers(transcript).filter((s) => s.nameable).map((s) => s.id));
    const names = { ...transcript.names };
    const changed: string[] = [];
    for (const [id, raw] of Object.entries(input.names)) {
      if (!nameable.has(id)) continue;
      const name = raw?.trim().slice(0, 80) ?? '';
      if (!name) {
        delete names[id];
        continue;
      }
      // O mesmo nome de novo não conta como outra confirmação da voz.
      if (names[id] && sameName(names[id], name)) continue;
      names[id] = name;
      changed.push(id);
    }

    const named = { ...transcript, names };
    // O nome antes da voz: se ele não couber no disco, repetir o pedido não conta a voz duas vezes.
    const undo = await saveJson(deps, dir, named);
    try {
      // Duas vozes num pedido: se a segunda falhasse, a primeira contaria de novo na repetição.
      deps.voices.atomic(() => learnVoices(deps, meetingKey(projectDir, input.meetingId), names, changed));
    } catch (error) {
      // Com o nome já gravado, repetir o pedido pularia a voz.
      await undo();
      throw error;
    }
    await saveMarkdown(deps, dir, input.meetingId, named);
    await deps.git.commit(projectDir, [`${MEETINGS_FOLDER}/${input.meetingId}`], commitMessage.nameSpeakers(input.meetingId)).catch(onlyCommitFailed);
    return readTranscript(deps, input.projectId, input.meetingId);
  });
}

/** Leva às vozes salvas os falantes que acabaram de ganhar nome. */
function learnVoices(deps: MeetingsDeps, meeting: string, names: Record<string, string>, changed: readonly string[]): void {
  const clusters = deps.voices.clusters(meeting);
  const now = deps.clock.now().toISOString();
  // A separação pode partir uma pessoa em dois falantes: a reunião conta uma vez para a voz dela.
  const counted: typeof clusters = [];
  for (const id of changed) {
    const name = names[id]!;
    const cluster = clusters.find((c) => c.speaker === id);
    if (!cluster) continue;
    const saved = deps.voices.voices().find((v) => v.channel === cluster.channel && sameName(v.name, name));
    if (saved && saved.model !== cluster.model && cluster.model !== deps.diarizer.model) continue;
    if (!saved || saved.model !== cluster.model) {
      deps.voices.saveVoice({ name, channel: cluster.channel, model: cluster.model, centroid: cluster.centroid, meetings: 1, updatedAt: now });
      counted.push(cluster);
      continue;
    }
    const matches = (c: typeof cluster) => cosine(c.centroid, saved.centroid) >= VOICE_THRESHOLDS.high;
    // Quem já tinha o nome só contou se a voz passou do limiar.
    const already = clusters.some(
      (c) => c.channel === cluster.channel && sameName(names[c.speaker] ?? '', name) && (counted.includes(c) || (!changed.includes(c.speaker) && matches(c))),
    );
    if (already || !matches(cluster)) continue;
    const centroid = blendCentroid(saved.centroid, saved.meetings, cluster.centroid);
    deps.voices.saveVoice({ name: saved.name, channel: saved.channel, model: saved.model, centroid, meetings: saved.meetings + 1, updatedAt: now });
    counted.push(cluster);
  }
}
