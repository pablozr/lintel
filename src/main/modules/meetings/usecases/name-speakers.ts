import { join } from 'node:path';
import type { MeetingTranscript, NameSpeakersInput } from '../../../../shared/contracts';
import { assertMeetingId, commitMessage, MEETINGS_FOLDER } from '../domain/meeting';
import { blendCentroid, cosine, meetingKey, sameName, VOICE_THRESHOLDS } from '../domain/speakers';
import { readTranscriptJson, transcriptFiles, transcriptJson, transcriptMarkdown, transcriptSpeakers } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';
import { onlyCommitFailed } from './correction-files';
import { readTranscript } from './read-transcript';

/**
 * Dá nome aos falantes da diarização: reescreve a transcrição com os nomes e faz o commit. A voz
 * de quem ganhou nome vai para o `vozes.sqlite` (ADR-0015): pessoa nova no canal, a voz é salva;
 * pessoa conhecida, o centroide só se mexe se a voz passou do limiar alto, para um nome errado
 * na faixa de dúvida não estragar a voz salva (ADR-0019). Voz salva e cluster de modelos de embedding
 * diferentes não se comparam: a voz é trocada se o cluster é do modelo atual, e fica como está se é
 * de uma reunião transcrita antes da troca (ADR-0028).
 */
export async function nameSpeakers(deps: MeetingsDeps, input: NameSpeakersInput): Promise<MeetingTranscript> {
  assertMeetingId(input.meetingId);
  const projectDir = deps.projectDir(input.projectId);
  const dir = join(projectDir, MEETINGS_FOLDER, input.meetingId);
  const text = await deps.files.readText(join(dir, transcriptFiles.json));
  const transcript = text === null ? null : readTranscriptJson(text);
  if (!transcript) throw new Error('Esta reunião ainda não tem transcrição.');

  const nameable = new Set(transcriptSpeakers(transcript).filter((s) => s.nameable).map((s) => s.id));
  const names = { ...transcript.names };
  const clusters = deps.voices.clusters(meetingKey(projectDir, input.meetingId));
  const now = deps.clock.now().toISOString();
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
    const cluster = clusters.find((c) => c.speaker === id);
    if (!cluster) continue;
    const saved = deps.voices.voices().find((v) => v.channel === cluster.channel && sameName(v.name, name));
    if (saved && saved.model !== cluster.model && cluster.model !== deps.diarizer.model) continue;
    if (!saved || saved.model !== cluster.model) {
      deps.voices.saveVoice({ name, channel: cluster.channel, model: cluster.model, centroid: cluster.centroid, meetings: 1, updatedAt: now });
    } else if (cosine(cluster.centroid, saved.centroid) >= VOICE_THRESHOLDS.high) {
      const centroid = blendCentroid(saved.centroid, saved.meetings, cluster.centroid);
      deps.voices.saveVoice({ name: saved.name, channel: saved.channel, model: saved.model, centroid, meetings: saved.meetings + 1, updatedAt: now });
    }
  }

  const named = { ...transcript, names };
  await deps.files.writeText(join(dir, transcriptFiles.json), transcriptJson(named));
  await deps.files.writeText(join(dir, transcriptFiles.markdown), transcriptMarkdown(input.meetingId, named));
  await deps.git.commit(projectDir, [`${MEETINGS_FOLDER}/${input.meetingId}`], commitMessage.nameSpeakers(input.meetingId)).catch(onlyCommitFailed);
  return readTranscript(deps, input.projectId, input.meetingId);
}
