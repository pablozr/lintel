import { stageInfo } from '../../../../shared/stage-paths';
import { pdfFooter, pdfHtml, type PdfDocumentInput } from '../domain/pdf-document';
import { changeMarkdown } from '../domain/requirements-change';
import type { ArtifactsDeps } from '../ports';
import { exportFileName } from './export-pdf';
import { loadRequirementsChange } from './load-requirements-change';

/**
 * Exporta um PDF só com o que mudou desde a versão aprovada, para o cliente aprovar (ADR-0037).
 * Devolve onde gravou, ou null se a pessoa cancelou.
 */
export async function exportRequirementsChange(deps: ArtifactsDeps, projectId: string): Promise<string | null> {
  const change = await loadRequirementsChange(deps, projectId);
  if (change.problem) throw new Error(change.problem);
  if (!change.approved || (!change.items.length && !change.others.length)) throw new Error('Nada mudou desde a versão aprovada.');

  const { projectName, versions } = await deps.stages.stage(projectId, 'requisitos');
  const document: PdfDocumentInput = {
    projectName,
    stageLabel: stageInfo('requisitos').label,
    markdown: changeMarkdown(projectName, change.approved, change),
    fallbackTitle: 'Mudança nos requisitos',
    version: versions.length,
    hash: versions[0]?.hash ?? null,
    exportedAt: deps.clock.now(),
    approval: null,
  };
  const target = await deps.pdf.choose(exportFileName(projectName, 'requisitos-mudanca', document.version, 'pdf'));
  if (!target) return null;
  await deps.pdf.write(target, await deps.printer.print(pdfHtml(document), pdfFooter(document)));
  return target;
}
