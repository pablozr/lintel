import { join } from 'node:path';
import type { CorrectLineInput, MeetingTranscript } from '../../../../shared/contracts';
import { correctionOf, correctionsFile, correctionsJson, correctSegment, readCorrections } from '../domain/corrections';
import { assertMeetingId, commitMessage, MEETINGS_FOLDER } from '../domain/meeting';
import { readTranscriptJson, transcriptFiles, transcriptJson, transcriptMarkdown } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';
import { readTranscript } from './read-transcript';

const MAX_LINE_LENGTH = 5_000;

/**
 * Conserta o texto ou o falante de uma fala (ADR-0034): guarda a correção com o original e reescreve a
 * transcrição que os agentes leem. O commit na pasta da reunião deixa desatualizadas as etapas aprovadas depois dela.
 */
export async function correctLine(deps: MeetingsDeps, input: CorrectLineInput): Promise<MeetingTranscript> {
  assertMeetingId(input.meetingId);
  const projectDir = deps.projectDir(input.projectId);
  const dir = join(projectDir, MEETINGS_FOLDER, input.meetingId);
  const [json, saved] = await Promise.all([
    deps.files.readText(join(dir, transcriptFiles.json)),
    deps.files.readText(join(dir, correctionsFile)),
  ]);
  const transcript = json === null ? null : readTranscriptJson(json);
  if (!transcript) throw new Error('Esta reunião ainda não tem transcrição.');
  const corrections = readCorrections(saved);
  if (!corrections) throw new Error(`O arquivo ${correctionsFile} desta reunião está estragado. Conserte ou apague o arquivo antes de corrigir.`);

  const segment = transcript.segments[input.line];
  // A reunião foi transcrita de novo com a tela aberta: a fala deste número já é outra.
  if (!segment || segment.text !== input.current) throw new Error('A transcrição mudou. Abra a reunião de novo para corrigir.');
  const text = input.text.trim().replace(/\s+/g, ' ');
  if (!text) throw new Error('A fala não pode ficar vazia.');
  if (text.length > MAX_LINE_LENGTH) throw new Error(`A fala pode ter até ${MAX_LINE_LENGTH} caracteres.`);
  const speakers = new Set(transcript.segments.map((s) => s.speaker));
  if (!speakers.has(input.speaker) && correctionOf(corrections, segment)?.original.speaker !== input.speaker)
    throw new Error('Este falante não está na reunião.');

  if (text !== segment.text || input.speaker !== segment.speaker) {
    const fixed = correctSegment(corrections, segment, { text, speaker: input.speaker });
    const next = { ...transcript, segments: transcript.segments.map((s) => (s === segment ? fixed.segment : s)) };
    // As correções primeiro: se cair no meio, o original não se perde.
    await deps.files.writeText(join(dir, correctionsFile), correctionsJson(fixed.corrections));
    await deps.files.writeText(join(dir, transcriptFiles.json), transcriptJson(next));
    await deps.files.writeText(join(dir, transcriptFiles.markdown), transcriptMarkdown(input.meetingId, next));
    await deps.git.commit(projectDir, [`${MEETINGS_FOLDER}/${input.meetingId}`], commitMessage.correct(input.meetingId));
  }
  return readTranscript(deps, input.projectId, input.meetingId);
}
