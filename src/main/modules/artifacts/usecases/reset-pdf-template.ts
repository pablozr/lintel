import { APP_LOGOS, TEMPLATE_FILE, TEMPLATE_FOLDER } from '../domain/document-template';
import type { ArtifactsDeps } from '../ports';
import { keepTemplateEdits } from './keep-template-edits';

/** "Voltar ao padrão": tira o yaml e o logotipo que o app copiou; outros arquivos ficam. */
export async function resetPdfTemplate(deps: ArtifactsDeps, projectId: string): Promise<void> {
  const { dir, files } = await keepTemplateEdits(deps, projectId);
  // O yaml é lido com qualquer caixa (o Windows não diferencia), mas o git e a lista diferenciam.
  const present = files
    .filter((name) => APP_LOGOS.includes(name) || `${TEMPLATE_FOLDER}/${name}`.toLowerCase() === TEMPLATE_FILE)
    .map((name) => `${TEMPLATE_FOLDER}/${name}`);
  if (!present.length) return;
  for (const path of present) await deps.files.remove(dir, path);
  await deps.commits.commit(dir, [TEMPLATE_FOLDER], 'projeto: volta o PDF ao modelo padrão');
}
