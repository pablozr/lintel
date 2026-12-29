import type { PdfTemplateView } from '../../../../shared/contracts';
import { parseMarkdown } from '../../../../shared/markdown';
import { emptyTemplate, InvalidTemplate, parseTemplate } from '../domain/document-template';
import { REQUIREMENTS_FILES } from '../domain/requirements';
import type { ArtifactsDeps } from '../ports';
import { readLogo, readTemplateSource } from './read-pdf-template';

/** O modelo como o diálogo mostra: um erro vem escrito, sem impedir de abrir. */
export async function loadPdfTemplate(deps: ArtifactsDeps, projectId: string): Promise<PdfTemplateView> {
  const { dir } = await deps.stages.stage(projectId, 'requisitos');
  const markdown = (await deps.files.read(dir, REQUIREMENTS_FILES.document)) ?? '';
  const titles = parseMarkdown(markdown).flatMap((b) => (b.kind === 'heading' && b.level === 2 ? [b.inline.map((p) => p.text).join('').trim()] : []));
  const view: PdfTemplateView = { template: emptyTemplate(), documentSections: [...new Set(titles)], logo: null, saved: false, problem: null, locked: false };
  try {
    const source = await readTemplateSource(deps, dir);
    if (source === null) return view;
    view.saved = true;
    view.template = parseTemplate(source);
  } catch (error) {
    return { ...view, saved: true, locked: true, problem: (error as Error).message };
  }
  try {
    if (view.template.logo) view.logo = await readLogo(deps, dir, view.template.logo);
  } catch (error) {
    if (!(error instanceof InvalidTemplate)) throw error;
    view.problem = error.message;
  }
  return view;
}
