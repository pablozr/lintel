import { TEMPLATE_FOLDER } from '../domain/document-template';
import type { ArtifactsDeps } from '../ports';

/** Antes de o app mexer em `modelo/`: o que foi escrito à mão vira versão no git e dá para recuperar. */
export async function keepTemplateEdits(deps: ArtifactsDeps, projectId: string): Promise<{ dir: string; files: string[] }> {
  if (deps.agentActive(projectId)) throw new Error('O agente está trabalhando neste projeto. Espere ele terminar para mudar isto.');
  const { dir } = await deps.stages.stage(projectId, 'requisitos');
  await deps.files.assertPlainFolder(dir, TEMPLATE_FOLDER);
  const files = await deps.files.list(dir, TEMPLATE_FOLDER);
  if (files.length) await deps.commits.commit(dir, [TEMPLATE_FOLDER], 'projeto: guarda o modelo do PDF editado à mão');
  return { dir, files };
}
