import { readRequirements, REQUIREMENTS_FILES } from '../domain/requirements';
import { readStress, STRESS_FILE, type StressReading } from '../domain/stress';
import type { ArtifactsDeps } from '../ports';

/** Os cartões da prova de estresse, conferidos contra os requisitos do projeto (ADR-0051). */
export async function loadStress({ files }: Pick<ArtifactsDeps, 'files'>, dir: string): Promise<StressReading> {
  const [yaml, stress] = await Promise.all([files.read(dir, REQUIREMENTS_FILES.source), files.read(dir, STRESS_FILE)]);
  const requirements = yaml === null ? null : readRequirements(yaml).requirements;
  const missing = (what: string): StressReading => ({ cards: null, written: 0, unknown: [], problems: [`Falta ${what}.`] });
  if (!requirements) return missing('um requisitos/requisitos.yaml válido');
  if (stress === null) return missing(`o ${STRESS_FILE}`);
  return readStress(stress, requirements);
}
