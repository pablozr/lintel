import type { CorrectLineInput, MeetingTranscript } from '../../../../shared/contracts';
import { MAX_LINE_LENGTH, tidyLine } from '../../../../shared/replace-words';
import { correctionOf, correctSegment } from '../domain/corrections';
import type { MeetingsDeps } from '../ports';
import { lineProblem, oneAtATime, openCorrections, retryCommit, saveCorrections } from './correction-files';
import { readTranscript } from './read-transcript';

/**
 * Conserta o texto ou o falante de uma fala (ADR-0034): guarda a correção com o original e reescreve a
 * transcrição que os agentes leem. O commit na pasta da reunião deixa desatualizadas as etapas aprovadas depois dela.
 */
export function correctLine(deps: MeetingsDeps, input: CorrectLineInput): Promise<MeetingTranscript> {
  return oneAtATime(deps, input.projectId, input.meetingId, async () => {
    const { transcript, corrections } = await openCorrections(deps, input.projectId, input.meetingId);
    const segment = transcript.segments[input.line];
    const text = tidyLine(input.text);
    const done = segment?.text === text && segment.speaker === input.speaker;
    if (done && (await retryCommit(deps, input.projectId, input.meetingId))) return readTranscript(deps, input.projectId, input.meetingId);
    // A reunião foi transcrita de novo com a tela aberta: a fala deste número já é outra.
    if (!segment || segment.text !== input.current) throw new Error('A transcrição mudou. Abra a reunião de novo para corrigir.');
    const problem = lineProblem(text);
    if (problem === 'vazia') throw new Error('A fala não pode ficar vazia.');
    if (problem === 'longa') throw new Error(`A fala pode ter até ${MAX_LINE_LENGTH} caracteres.`);
    const speakers = new Set(transcript.segments.map((s) => s.speaker));
    if (!speakers.has(input.speaker) && correctionOf(corrections, segment)?.original.speaker !== input.speaker)
      throw new Error('Este falante não está na reunião.');

    if (!done) {
      const fixed = correctSegment(corrections, segment, { text, speaker: input.speaker });
      const next = { ...transcript, segments: transcript.segments.map((s) => (s === segment ? fixed.segment : s)) };
      await saveCorrections(deps, input.projectId, input.meetingId, next, fixed.corrections);
    }
    return readTranscript(deps, input.projectId, input.meetingId);
  });
}
