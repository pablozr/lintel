import { matchesTerms, searchTerms } from '../../meetings';
import { AccessError, limitResults, type Found } from '../domain/result';
import type { AccessSession } from '../ports';
import { openSharedProject } from './open-shared-project';

/** As falas lidas das pastas, e não do índice, que pode estar velho com o app fechado. */
export async function searchSpeeches(session: AccessSession, input: { projeto: string; busca: string; limite?: number }) {
  const { id, name, content, mask } = await openSharedProject(session, input.projeto);
  const terms = searchTerms(input.busca);
  if (!terms.length) throw new AccessError('Escreva ao menos uma palavra para buscar.');
  const meetings = (await content.meetings()).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  // Mascara antes de comparar: buscar um nome oculto não pode dizer onde ele aparece.
  const lines = meetings.flatMap((meeting) =>
    meeting.segments.map((s) => ({
      reuniao: mask(meeting.id),
      data: mask(meeting.date),
      mmss: s.clock,
      falante: mask(s.speaker),
      texto: mask(s.text.trim()),
    })),
  );
  const matches = lines.filter((line) => matchesTerms(line.texto, terms));
  return { projeto: { id, nome: name }, ...limitResults(matches, input.limite), avisos: content.warnings.map(mask) } satisfies Found<unknown>;
}
