import { matchesTerms, searchTerms } from '../../meetings';
import { readRequirements, REQUIREMENTS_FILES, SECTIONS } from '../../artifacts';
import { limitResults, mapTexts, type Found } from '../domain/result';
import type { AccessSession } from '../ports';
import { speechOf } from './load-speech';
import { openSharedProject } from './open-shared-project';

export async function searchRequirements(session: AccessSession, input: { projeto: string; busca?: string; limite?: number }) {
  const { id, name, content, mask } = await openSharedProject(session, input.projeto);
  const source = await content.file(REQUIREMENTS_FILES.source);
  const { requirements, error } = source === null ? { requirements: null, error: null } : readRequirements(source);
  const meetings = new Map((await content.meetings()).map((m) => [m.id, m]));
  const items = SECTIONS.flatMap((section) =>
    (requirements?.[section.field] ?? []).map((item) => ({
      id: item.id,
      tipo: section.title,
      texto: item.text,
      criterios: item.criteria,
      inferido: item.inferred,
      arquivo: REQUIREMENTS_FILES.source,
      fala: item.origin ? speechOf(item.origin, meetings) : null,
    })),
  ).map((item) => mapTexts(item, mask));
  const terms = searchTerms(input.busca ?? '');
  const matches = items.filter((item) =>
    matchesTerms([item.id, item.texto, ...item.criterios, item.fala?.falante, item.fala?.texto].join('\n'), terms),
  );
  const warnings = [...(source === null ? ['Este projeto ainda não tem requisitos.'] : []), ...(error ? [error] : []), ...content.warnings];
  return { projeto: { id, nome: name }, ...limitResults(matches, input.limite), avisos: warnings.map(mask) } satisfies Found<unknown>;
}
