import type { StageId } from '../../../../shared/contracts';
import { documentFile, stageInfo } from '../../../../shared/stage-paths';
import { pdfFooter, pdfHtml, type PdfDocumentInput } from '../domain/pdf-document';
import { REQUIREMENTS_FILES } from '../domain/requirements';
import { slug } from '../domain/slug';
import type { ArtifactsDeps } from '../ports';
import { readPdfTemplate } from './read-pdf-template';

/**
 * Exporta um documento da etapa como PDF formal (ADR-0011): capa com versão, data e aprovação, e
 * o commit no rodapé. Devolve onde gravou, ou null se o usuário cancelou.
 */
export async function exportPdf(deps: ArtifactsDeps, projectId: string, stage: StageId, path: string): Promise<string | null> {
  const document = await readDocument(deps, projectId, stage, path);
  const target = await deps.pdf.choose(pdfFileName(document.projectName, stageInfo(stage).folder, path, document.version));
  if (!target) return null;
  await deps.pdf.write(target, await print(deps, document));
  return target;
}

/** O PDF formal em bytes, para quem o põe em outro lugar (o pacote dos devs). */
export async function printDocument(deps: ArtifactsDeps, projectId: string, stage: StageId, path: string): Promise<Uint8Array> {
  return print(deps, await readDocument(deps, projectId, stage, path));
}

function print(deps: ArtifactsDeps, document: PdfDocumentInput): Promise<Uint8Array> {
  return deps.printer.print(pdfHtml(document), pdfFooter(document));
}

async function readDocument(deps: ArtifactsDeps, projectId: string, stage: StageId, path: string): Promise<PdfDocumentInput> {
  const { label } = stageInfo(stage);
  if (!path.endsWith('.md') || path.split('/').some((part) => !part || part === '..'))
    throw new Error(`Documento inválido: ${path}`);
  const { dir, projectName, versions } = await deps.stages.stage(projectId, stage);
  const file = documentFile(stage, path);
  const markdown = await deps.files.read(dir, file);
  if (markdown === null) throw new Error(`O documento ${path} não existe mais.`);
  const [latest] = versions;
  const committed = latest && await deps.commits.read(dir, latest.hash, file);
  // O checkout no Windows pode trocar LF por CRLF sem mudar o texto.
  const matches = latest && committed?.replaceAll('\r\n', '\n') === markdown.replaceAll('\r\n', '\n');
  const template = stage === 'requisitos' ? await readPdfTemplate(deps, dir) : undefined;
  return {
    // As seções do modelo são as do requisitos.md; outro documento da etapa só leva a marca.
    ...(template && { template: file === REQUIREMENTS_FILES.document ? template : { ...template, sections: [] } }),
    projectName,
    stageLabel: label,
    markdown,
    fallbackTitle: path.replace(/\.md$/, ''),
    version: matches ? versions.length : 0,
    hash: matches ? latest.hash : null,
    exportedAt: deps.clock.now(),
    approval: matches ? latest.approval ?? null : null,
  };
}

/** `portal-do-cliente-requisitos-v3.pdf`: sem acento, minúsculo, com hífens. */
export function pdfFileName(projectName: string, folder: string, path: string, version: number): string {
  const stem = path.split('/').at(-1)?.replace(/\.md$/, '') ?? folder;
  const name = stem === folder ? folder : `${folder}-${stem}`;
  return exportFileName(projectName, name, version, 'pdf');
}

export function exportFileName(projectName: string, name: string, version: number, extension: string): string {
  return `${slug(projectName) || 'projeto'}-${slug(name)}-${version ? 'v' + version : 'rascunho'}.${extension}`;
}
