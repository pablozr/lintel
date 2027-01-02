import { STRESS_FILES } from '../../../../shared/stress';
import { readRequirements, REQUIREMENTS_FILES } from '../domain/requirements';
import { readStress, unreadable, type StressReading } from '../domain/stress';
import type { ArtifactsDeps } from '../ports';

/** Os cartões da prova de estresse, conferidos contra os requisitos do projeto (ADR-0051). */
export async function loadStress({ files }: Pick<ArtifactsDeps, 'files'>, dir: string): Promise<StressReading> {
  const [yaml, stress] = await Promise.all([files.read(dir, REQUIREMENTS_FILES.source), files.read(dir, STRESS_FILES.cards)]);
  const requirements = yaml === null ? null : readRequirements(yaml).requirements;
  if (!requirements) return unreadable('Falta um requisitos/requisitos.yaml válido.');
  if (stress === null) return unreadable(`Falta o ${STRESS_FILES.cards}.`);
  return readStress(stress, requirements);
}
