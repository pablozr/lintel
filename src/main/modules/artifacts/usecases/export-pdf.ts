import { STAGES, type StageId } from '../../../../shared/contracts';
import { pdfFooter, pdfHtml } from '../domain/pdf-document';
import type { ArtifactsDeps } from '../ports';

/**
 * Exporta um documento da etapa como PDF formal (ADR-0011): capa com versão, data e aprovação, e
 * o commit no rodapé. Devolve onde gravou, ou null se o usuário cancelou.
 */
export async function exportPdf(deps: ArtifactsDeps, projectId: string, stage: StageId, path: string): Promise<string | null> {
  const folder = STAGES.find((s) => s.id === stage)?.folder;
  if (!folder) throw new Error(`Etapa desconhecida: ${stage}`);
  if (!path.endsWith('.md') || path.split('/').some((part) => !part || part === '..'))
    throw new Error(`Documento inválido: ${path}`);
  const { dir, projectName, versions } = await deps.stages.stage(projectId, stage);
  const markdown = await deps.files.read(dir, `${folder}/${path}`);
  if (markdown === null) throw new Error(`O documento ${path} não existe mais.`);

  const [latest] = versions;
  const input = {
    projectName,
    stageLabel: STAGES.find((s) => s.id === stage)?.label ?? stage,
    markdown,
    fallbackTitle: path.replace(/\.md$/, ''),
    version: versions.length,
    hash: latest?.hash ?? null,
    exportedAt: deps.clock.now(),
    approval: latest?.approval ?? null,
  };
  const target = await deps.pdf.choose(pdfFileName(projectName, folder, path, versions.length));
  if (!target) return null;
  await deps.pdf.write(target, await deps.printer.print(pdfHtml(input), pdfFooter(input)));
  return target;
}

/** `portal-do-cliente-requisitos-v3.pdf`: sem acento, minúsculo, com hífens. */
export function pdfFileName(projectName: string, folder: string, path: string, version: number): string {
  const slug = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  const stem = path.split('/').at(-1)?.replace(/\.md$/, '') ?? folder;
  const name = stem === folder ? folder : `${folder}-${stem}`;
  return `${slug(projectName) || 'projeto'}-${slug(name)}-v${version}.pdf`;
}
