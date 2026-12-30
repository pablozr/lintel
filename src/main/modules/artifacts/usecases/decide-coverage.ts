import type { CoverageDecision, CoverageView } from '../../../../shared/contracts';
import { countCitations, COVERAGE_FILES, decisionsYaml, gapKey } from '../domain/coverage';
import type { ArtifactsDeps } from '../ports';
import { inTurn } from './in-turn';
import { inspectCoverage, loadCoverage } from './load-coverage';

/**
 * Grava o que a pessoa decidiu sobre estas falas, com um commit só do arquivo de decisões. `null`
 * desfaz a decisão. O texto do pedido vem dos arquivos do projeto, nunca da tela.
 */
export function decideCoverage(
  deps: ArtifactsDeps,
  projectId: string,
  speeches: readonly { meeting: string; time: string }[],
  decision: CoverageDecision | null,
): Promise<CoverageView> {
  return inTurn(projectId, async () => {
    const { dir } = await deps.stages.stage(projectId, 'requisitos');
    const { requirements, gaps, decisions } = await inspectCoverage(deps, dir);
    if (!decisions) throw new Error(`O arquivo ${COVERAGE_FILES.decisions} está com erro. Conserte-o antes de decidir outra fala.`);

    const cited = requirements ? countCitations(requirements) : new Map<string, number>();
    const next = new Map(decisions.map((d) => [gapKey(d.origin), d]));
    for (const speech of speeches) {
      const key = gapKey(speech);
      const gap = gaps?.find((g) => gapKey(g.origin) === key) ?? next.get(key);
      if (!gap) throw new Error(`A fala ${speech.time} da reunião ${speech.meeting} não está mais na lista.`);
      // Recriar a entrada, em vez de alterá-la, conta de novo os itens que citam a fala.
      next.delete(key);
      if (decision) next.set(key, { origin: gap.origin, request: gap.request, decision, citations: cited.get(key) ?? 0 });
    }

    const text = decisionsYaml([...next.values()]);
    if ((await deps.files.read(dir, COVERAGE_FILES.decisions)) !== text) await deps.files.write(dir, COVERAGE_FILES.decisions, text);
    // Mesmo sem mudança no disco: o commit anterior pode ter falhado. Sem nada a gravar, não cria commit.
    await deps.commits.commit(dir, [COVERAGE_FILES.decisions], 'projeto: decide falas sem requisito');
    return loadCoverage(deps, dir);
  });
}
