import { join } from 'node:path';
import type { MeetingTranscript, TranscriptLine, TranscriptSpeakerInfo } from '../../../../shared/contracts';
import { correctionOf, correctionsFile, readCorrections } from '../domain/corrections';
import { assertMeetingId, meetingFiles, MEETINGS_FOLDER, parseNotesMarkdown } from '../domain/meeting';
import { introNames, matchClusters, meetingKey, sameName } from '../domain/speakers';
import { readTranscriptJson, transcriptFiles, transcriptLine, transcriptSpeakers, type Transcript, type TranscriptSegment } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';

/**
 * As falas da transcrição final, para a tela tocar o áudio de cada uma, e as notas da gravação,
 * para aparecerem no tempo em que foram escritas. Sem transcrição ainda, as falas vêm vazias.
 * Cada falante sem nome vem com a sugestão: a voz salva mais parecida, senão o nome que ele
 * disse ao se apresentar (ADR-0015).
 */
export async function readTranscript(deps: MeetingsDeps, projectId: string, meetingId: string): Promise<MeetingTranscript> {
  assertMeetingId(meetingId);
  const projectDir = deps.projectDir(projectId);
  const dir = join(projectDir, MEETINGS_FOLDER, meetingId);
  const [json, notes, saved] = await Promise.all([
    deps.files.readText(join(dir, transcriptFiles.json)),
    deps.files.readText(join(dir, meetingFiles.notes)),
    deps.files.readText(join(dir, correctionsFile)),
  ]);
  const transcript = json === null ? null : readTranscriptJson(json);
  const corrections = readCorrections(saved) ?? [];
  const toLine = (segment: TranscriptSegment): TranscriptLine => {
    const original = correctionOf(corrections, segment)?.original;
    const changed = original && (original.text !== segment.text || original.speaker !== segment.speaker);
    return changed ? { ...transcriptLine(segment), original } : transcriptLine(segment);
  };
  return {
    lines: transcript?.segments.map(toLine) ?? [],
    notes: notes === null ? [] : parseNotesMarkdown(notes),
    speakers: transcript ? suggestNames(deps, meetingKey(projectDir, meetingId), transcript) : [],
  };
}

function suggestNames(deps: MeetingsDeps, key: string, transcript: Transcript): TranscriptSpeakerInfo[] {
  const speakers = transcriptSpeakers(transcript);
  const open = speakers.filter((s) => s.nameable && !s.name);
  if (open.length === 0) return speakers;
  // Uma pessoa já nomeada nesta reunião não é sugerida para outro falante.
  const named = speakers.flatMap((s) => (s.name ? [s.name] : []));
  const voices = deps.voices.voices().filter((v) => !named.some((n) => sameName(n, v.name)));
  const clusters = deps.voices.clusters(key).filter((c) => open.some((s) => s.id === c.speaker));
  const matches = matchClusters(
    clusters.map((c) => ({ id: c.speaker, channel: c.channel, model: c.model, centroid: c.centroid })),
    voices,
  );
  const intro = introNames(transcript.segments);
  return speakers.map((s) => {
    if (!s.nameable || s.name) return s;
    const match = matches.get(s.id);
    if (match) return { ...s, suggestion: { name: match.voice.name, source: 'voz', sure: match.sure } };
    const said = intro.get(s.id);
    return said ? { ...s, suggestion: { name: said, source: 'apresentacao', sure: false } } : s;
  });
}
