import {
  ADR_FILES,
  adrPath,
  ARCHITECTURE_FILES,
  prepareAdrTraces,
  readAdrs,
  readArchitecture,
  readRequirements,
  requirementItems,
  REQUIREMENTS_FILES,
} from '../../artifacts';
import { matchesTerms, searchTerms } from '../../meetings';
import { limitResults, mapTexts, type Found } from '../domain/result';
import type { AccessSession } from '../ports';
import { speechOf } from './load-speech';
import { openSharedProject } from './open-shared-project';

/** As ADRs do `adr/adrs.yaml`, cada uma com os requisitos que atende e a fala de onde saíram (ADR-0016). */
export async function searchDecisions(session: AccessSession, input: { projeto: string; busca?: string; limite?: number }) {
  const { id, name, content, mask } = await openSharedProject(session, input.projeto);
  const [adrsYaml, decisionsYaml, requirementsYaml] = await Promise.all(
    [ADR_FILES.source, ARCHITECTURE_FILES.decisions, REQUIREMENTS_FILES.source].map((path) => content.file(path)),
  );
  const adrs = adrsYaml == null ? null : readAdrs(adrsYaml);
  const architecture = decisionsYaml == null ? null : readArchitecture(decisionsYaml);
  const requirements = requirementsYaml == null ? null : readRequirements(requirementsYaml);
  const meetings = new Map((await content.meetings()).map((m) => [m.id, m]));
  const items = requirementItems(requirements?.requirements ?? null);
  const traces = prepareAdrTraces(adrs?.set?.adrs ?? [], architecture?.architecture ?? null, items).withQuotes(
    new Map([...meetings].map(([meeting, { segments }]) => [meeting, segments])),
  );
  const decisions = traces.map((trace, index) => {
    const title = mask(trace.title);
    const masked = mapTexts(
      {
        numero: trace.number,
        titulo: trace.title,
        estado: trace.state,
        substituidaPor: trace.replacedBy,
        data: adrs!.set!.adrs[index]!.date,
        contexto: trace.context,
        decisao: trace.decision,
        alternativas: trace.alternatives.map((a) => ({ opcao: a.option, porque: a.rejected })),
        consequencias: trace.consequences,
        origens: trace.origins.map((origin) => {
          const item = items.get(origin.requirement);
          return { requisito: origin.requirement, texto: origin.text, fala: item?.origin ? speechOf(item.origin, meetings) : null };
        }),
      },
      mask,
    );
    // O nome do arquivo vem do título: com dado oculto nele, o nome inteiro o repetiria sem a troca.
    return { arquivo: title === trace.title ? mask(adrPath(trace)) : `adr/${trace.number}-*.md`, ...masked };
  });
  const terms = searchTerms(input.busca ?? '');
  const matches = decisions.filter((d) =>
    matchesTerms(
      [
        d.titulo,
        d.contexto,
        d.decisao,
        ...d.alternativas.flatMap((a) => [a.opcao, a.porque]),
        ...d.consequencias,
        ...d.origens.flatMap((o) => [o.requisito, o.texto, o.fala?.falante, o.fala?.texto]),
      ].join('\n'),
      terms,
    ),
  );
  const warnings = [
    ...(adrsYaml == null ? ['Este projeto ainda não tem ADRs.'] : []),
    ...(adrs?.errors ?? []),
    ...(architecture?.errors ?? []),
    ...(requirements?.error ? [requirements.error] : []),
    ...content.warnings,
  ];
  return { projeto: { id, nome: name }, ...limitResults(matches, input.limite), avisos: warnings.slice(0, 10).map(mask) } satisfies Found<unknown>;
}
