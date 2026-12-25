import { readRequirements, REQUIREMENTS_FILES } from '../domain/requirements';
import type { ArtifactsDeps } from '../ports';

/** Os termos do glossário dos requisitos, para a pessoa levar ao vocabulário da transcrição. */
export async function listGlossaryTerms(deps: ArtifactsDeps, projectId: string): Promise<string[]> {
  const { dir } = await deps.stages.stage(projectId, 'requisitos');
  const source = await deps.files.read(dir, REQUIREMENTS_FILES.source);
  const glossary = source === null ? [] : (readRequirements(source).requirements?.glossary ?? []);
  return glossary.map((entry) => entry.term).filter(Boolean);
}
