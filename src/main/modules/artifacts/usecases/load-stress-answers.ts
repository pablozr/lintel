import type { StressView } from '../../../../shared/contracts';
import { STRESS_FILES } from '../../../../shared/stress';
import { readRequirements, REQUIREMENTS_FILES } from '../domain/requirements';
import { readStress } from '../domain/stress';
import { hash, isDecided, readStressAnswers, stressSituations } from '../domain/stress-answers';
import type { ArtifactsDeps } from '../ports';

/** A prova de estresse com o que a pessoa já respondeu, e quanto falta (ADR-0055). */
export async function loadStressAnswers(deps: Pick<ArtifactsDeps, 'files'>, dir: string): Promise<StressView> {
  return (await inspectStressAnswers(deps, dir)).view;
}

/** `records` e `requirements` null: o arquivo está com erro, e nada pode ser gravado por cima. */
export async function inspectStressAnswers({ files }: Pick<ArtifactsDeps, 'files'>, dir: string) {
  const sources = await Promise.all([REQUIREMENTS_FILES.source, STRESS_FILES.cards, STRESS_FILES.answers].map((path) => files.read(dir, path)));
  const [yaml = null, proof = null, saved = null] = sources;
  const requirements = yaml === null ? null : readRequirements(yaml).requirements;
  const reading = requirements && proof !== null ? readStress(proof, requirements) : null;
  const { records, errors } = saved === null ? { records: [], errors: [] } : readStressAnswers(saved);
  const situations = requirements ? stressSituations(reading?.cards ?? [], records ?? [], requirements) : [];
  const current = situations.filter((s) => s.current);
  const view: StressView = {
    searched: proof !== null,
    lenses: reading?.lenses ?? [],
    situations,
    decided: current.filter(isDecided).length,
    total: current.length,
    revision: hash(sources),
    problems: [...(requirements ? [] : ['Falta um requisitos/requisitos.yaml válido.']), ...(reading?.problems ?? []), ...errors],
  };
  return { view, records, requirements };
}
