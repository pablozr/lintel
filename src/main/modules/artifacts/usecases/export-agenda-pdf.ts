import { agendaMarkdown, isDone } from '../domain/agenda';
import { pdfFooter, pdfHtml, type PdfDocumentInput } from '../domain/pdf-document';
import { slug } from '../domain/slug';
import type { ArtifactsDeps } from '../ports';
import { loadAgenda } from './agenda';
import { readPdfTemplate } from './read-pdf-template';

/**
 * Exporta a pauta da próxima reunião em PDF, com o mesmo texto do "copiar": só o que está em aberto.
 * Só lê o projeto. Devolve onde gravou, ou null se a pessoa cancelou.
 */
export async function exportAgendaPdf(deps: ArtifactsDeps, projectId: string): Promise<string | null> {
  const { dir, projectName } = await deps.stages.stage(projectId, 'requisitos');
  const view = await loadAgenda(deps, dir);
  if (view.broken) throw new Error('O arquivo projeto/pauta.yaml está com erro. Conserte-o antes de exportar.');
  if (!view.built) throw new Error('Monte a pauta antes de exportar.');
  if (view.items.every(isDone)) throw new Error('A pauta não tem nenhum item em aberto para exportar.');
  // O texto dos itens é dado: vai escapado para o Markdown, para não virar link, negrito nem tarefa.
  const items = view.items.map((item) => ({
    ...item,
    text: literal(item.text),
    origin: item.origin && { ...item.origin, meeting: literal(item.origin.meeting) },
  }));
  const template = await readPdfTemplate(deps, dir);
  const document: PdfDocumentInput = {
    ...(template && { template: { ...template, cover: false, sections: [] } }),
    projectName,
    stageLabel: 'Pauta',
    markdown: agendaMarkdown(view.built.date, items, view.left),
    fallbackTitle: 'pauta',
    version: 0,
    hash: null,
    exportedAt: view.built.date,
    approval: null,
    unversioned: true,
  };
  const target = await deps.pdf.choose(agendaFileName(projectName, view.built.date));
  if (!target) return null;
  await deps.pdf.write(target, await deps.printer.print(pdfHtml(document), pdfFooter(document)));
  return target;
}

function literal(text: string): string {
  return text.replace(/\s+/g, ' ').replace(/&/g, '&amp;').replace(/[\\[`*_=]/g, '\\$&');
}

/** `portal-do-cliente-pauta-2026-12-11.pdf`, com o dia em que a pauta foi montada. */
function agendaFileName(projectName: string, built: string): string {
  const date = new Date(built);
  const two = (n: number) => String(n).padStart(2, '0');
  const day = Number.isNaN(date.getTime()) ? '' : `-${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `${slug(projectName) || 'projeto'}-pauta${day}.pdf`;
}
