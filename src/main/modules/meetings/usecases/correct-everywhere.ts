import type { CorrectEverywhereInput, MeetingTranscript } from '../../../../shared/contracts';
import { linesToReplace, MAX_LINE_LENGTH, tidyLine } from '../../../../shared/replace-words';
import { correctSegment } from '../domain/corrections';
import { formatClock } from '../domain/meeting';
import type { MeetingsDeps } from '../ports';
import { CHANGED, finishCorrections, lineProblem, oneAtATime, openCorrections, saveCorrections } from './correction-files';
import { readTranscript } from './read-transcript';

/**
 * Troca uma palavra ou expressão nas falas que a pessoa escolheu na prévia. Cada fala vira uma
 * correção comum (ADR-0034), e o lote inteiro é um commit. Ou entram todas, ou nenhuma.
 */
export function correctEverywhere(deps: MeetingsDeps, input: CorrectEverywhereInput): Promise<MeetingTranscript> {
  return oneAtATime(deps, input.projectId, input.meetingId, async () => {
    if (!tidyLine(input.term)) throw new Error('Escreva a palavra ou expressão a trocar.');
    if (!input.lines.length) throw new Error('Escolha ao menos uma fala.');
    if (new Set(input.lines.map((l) => l.line)).size !== input.lines.length) throw new TypeError('Troca inválida.');
    const { transcript, corrections } = await openCorrections(deps, input.projectId, input.meetingId);
    const after = (current: string) => linesToReplace([current], input.term, input.replacement, input.caseSensitive)[0]?.after;
    const done = input.lines.every(({ line, current }) => transcript.segments[line] && transcript.segments[line].text === after(current));
    if (done) {
      await finishCorrections(deps, input.projectId, input.meetingId, transcript, corrections, true);
      return readTranscript(deps, input.projectId, input.meetingId);
    }

    let saved = corrections;
    const segments = [...transcript.segments];
    for (const { line, current } of input.lines) {
      const segment = transcript.segments[line];
      // A conta é refeita aqui: o que grava é o que a pessoa viu, ou nada.
      const text = segment?.text === current ? after(current) : undefined;
      if (!segment || text === undefined) throw new Error(CHANGED);
      const problem = lineProblem(text);
      const at = formatClock(segment.startMs / 1000);
      if (problem === 'vazia') throw new Error(`A fala de ${at} ficaria vazia. Desmarque essa fala ou mude a troca.`);
      if (problem === 'longa') throw new Error(`A fala de ${at} passaria de ${MAX_LINE_LENGTH} caracteres.`);
      const fixed = correctSegment(saved, segment, { text, speaker: segment.speaker });
      segments[line] = fixed.segment;
      saved = fixed.corrections;
    }

    await saveCorrections(deps, input.projectId, input.meetingId, { ...transcript, segments }, corrections, saved);
    return readTranscript(deps, input.projectId, input.meetingId);
  });
}
