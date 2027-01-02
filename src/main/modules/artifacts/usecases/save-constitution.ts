import type { ConstitutionRule } from '../../../../shared/contracts';
import { savedWithoutCommit } from '../../../platform/errors';
import { CONSTITUTION_FILE, constitutionMarkdown, numberRules } from '../domain/constitution';
import type { ArtifactsDeps } from '../ports';

/** Grava a constituição que a pessoa editou, com um commit só dela, e devolve as regras numeradas. */
export async function saveConstitution(deps: ArtifactsDeps, projectId: string, rules: readonly ConstitutionRule[]): Promise<ConstitutionRule[]> {
  const { dir } = await deps.stages.stage(projectId, 'arquitetura');
  const numbered = numberRules(rules);
  const markdown = constitutionMarkdown(numbered);
  if ((await deps.files.read(dir, CONSTITUTION_FILE)) !== markdown) await deps.files.write(dir, CONSTITUTION_FILE, markdown);
  // Mesmo sem mudança no disco: o commit anterior pode ter falhado. Sem nada a gravar, não cria commit.
  await deps.commits.commit(dir, [CONSTITUTION_FILE], 'projeto: atualiza a constituição').catch((error: unknown) => {
    throw savedWithoutCommit(error, 'Para registrar, salve de novo.');
  });
  return numbered;
}
