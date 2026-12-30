import { APP_LOGOS, TEMPLATE_FILE, TEMPLATE_FOLDER } from '../domain/document-template';
import type { ArtifactsDeps } from '../ports';
import { keepTemplateEdits } from './keep-template-edits';

/** "Voltar ao padrão": tira o yaml e o logotipo que o app copiou; outros arquivos ficam. */
export async function resetPdfTemplate(deps: ArtifactsDeps, projectId: string): Promise<void> {
  const { dir, files } = await keepTemplateEdits(deps, projectId);
  const paths = [TEMPLATE_FILE, ...APP_LOGOS.map((name) => `${TEMPLATE_FOLDER}/${name}`)];
  const present = paths.filter((path) => files.includes(path.slice(TEMPLATE_FOLDER.length + 1)));
  if (!present.length) return;
  for (const path of present) await deps.files.remove(dir, path);
  await deps.commits.commit(dir, [TEMPLATE_FOLDER], 'projeto: volta o PDF ao modelo padrão');
}
