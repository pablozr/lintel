import { documentTitle, parseMarkdown, type Block, type Inline } from '../../../../shared/markdown';

/** O que vai na capa e no rodapé do PDF formal (ADR-0011). */
export interface PdfDocumentInput {
  projectName: string;
  stageLabel: string;
  /** Markdown do documento da etapa. */
  markdown: string;
  /** Nome do arquivo, para o título quando o documento não começa por um `#`. */
  fallbackTitle: string;
  /** Número da versão da etapa: quantos commits mexeram na pasta dela. */
  version: number;
  /** Commit da versão exportada, que prova o que foi aprovado. */
  hash: string | null;
  /** Data da exportação, ISO. */
  exportedAt: string;
  approval: { version: number; by: string; date: string } | null;
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Data por extenso, que no papel não envelhece como "hoje". */
export function formalDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
}

/** `2026-12-17-1430` vira "17/12/2026, 14:30": o id da reunião como data absoluta. */
export function formalMeetingIds(text: string): string {
  return text.replace(/\b(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(?:-\d+)?\b/g, (_found, y, m, d, hh, mm) => `${d}/${m}/${y}, ${hh}:${mm}`);
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function inline(parts: Inline[]): string {
  return parts
    .map((part) => {
      const text = escapeHtml(formalMeetingIds(part.text)).replace(/\n/g, '<br>');
      if (part.kind === 'code') return `<code>${text}</code>`;
      if (part.kind === 'strong') return `<strong>${text}</strong>`;
      if (part.kind === 'em') return `<em>${text}</em>`;
      // No papel só o link de fora leva a algum lugar.
      if (part.kind === 'link' && /^https?:\/\//i.test(part.href ?? '')) return `<a href="${escapeHtml(part.href ?? '')}">${text}</a>`;
      // As notas do usuário (`==`) só têm cor na tela; no papel são texto do documento.
      return text;
    })
    .join('');
}

function listItem(html: string, checked: boolean | null): string {
  return checked === null ? `<li>${html}</li>` : `<li class="tarefa"><span class="caixa">${checked ? '✓' : ''}</span>${html}</li>`;
}

function block(b: Block): string {
  switch (b.kind) {
    case 'heading':
      return `<h${Math.min(b.level + 1, 6)}>${inline(b.inline)}</h${Math.min(b.level + 1, 6)}>`;
    case 'paragraph':
      return `<p>${inline(b.inline)}</p>`;
    case 'list': {
      const tag = b.ordered ? 'ol' : 'ul';
      return `<${tag}>${b.items.map((item, i) => listItem(inline(item), b.checked?.[i] ?? null)).join('')}</${tag}>`;
    }
    case 'code':
      return `<pre>${escapeHtml(b.text)}</pre>`;
    case 'quote':
      return `<blockquote>${inline(b.inline)}</blockquote>`;
    case 'rule':
      return '<hr>';
  }
}

/** Rodapé de cada página, no formato do `footerTemplate` do Chromium. */
export function pdfFooter(input: Pick<PdfDocumentInput, 'projectName' | 'stageLabel' | 'version' | 'hash'>): string {
  const left = escapeHtml(`${input.projectName} · ${input.stageLabel} · ${input.hash ? 'v' + input.version : 'Rascunho'}`);
  const hash = input.hash ? ` · commit ${escapeHtml(input.hash.slice(0, 12))}` : '';
  return `<div style="width:100%;padding:0 18mm;font:8px 'Segoe UI',Arial,sans-serif;color:#666;display:flex;justify-content:space-between">
<span>${left}${hash}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
}

/**
 * O documento da etapa como página HTML formal: capa (projeto, etapa, título, versão, data,
 * aprovação) e o corpo. Todo texto passa por `escapeHtml`: ele vem de agentes.
 */
export function pdfHtml(input: PdfDocumentInput): string {
  const blocks = parseMarkdown(input.markdown);
  const title = documentTitle(blocks);
  const body = (title ? blocks.slice(1) : blocks).map(block).join('\n');
  const approval = input.approval
    ? `Aprovado por ${escapeHtml(input.approval.by)} em ${formalDate(input.approval.date)} (aprovação v${input.approval.version})`
    : 'Versão para aprovação';
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>${escapeHtml(`${input.projectName} · ${title ?? input.fallbackTitle}`)}</title>
<style>
  @page { size: A4; margin: 22mm 18mm 20mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 10.5pt/1.55 'Segoe UI', Arial, sans-serif; color: #1a1a1a; }
  .capa { height: 235mm; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; }
  .capa .etapa { font-size: 9pt; letter-spacing: .12em; text-transform: uppercase; color: #666; margin: 0 0 6mm; }
  .capa h1 { font-size: 26pt; line-height: 1.2; margin: 0 0 4mm; letter-spacing: -.01em; }
  .capa .projeto { font-size: 13pt; color: #444; margin: 0; }
  .capa dl { display: grid; grid-template-columns: 34mm 1fr; gap: 2mm 6mm; margin: 0; font-size: 9.5pt; border-top: 1px solid #ccc; padding-top: 6mm; }
  .capa dt { color: #666; }
  .capa dd { margin: 0; }
  h2 { font-size: 15pt; margin: 9mm 0 3mm; padding-bottom: 1.5mm; border-bottom: 1px solid #ddd; page-break-after: avoid; }
  h3 { font-size: 12pt; margin: 6mm 0 2mm; page-break-after: avoid; }
  h4, h5, h6 { font-size: 10.5pt; margin: 4mm 0 1.5mm; page-break-after: avoid; }
  p { margin: 0 0 2.5mm; }
  ul, ol { margin: 0 0 2.5mm; padding-left: 6mm; }
  li { margin: 0 0 1mm; }
  li.tarefa { list-style: none; position: relative; }
  .caixa { position: absolute; left: -5.5mm; top: .7mm; width: 3.4mm; height: 3.4mm; border: 1px solid #888; border-radius: .6mm; font-size: 7.5pt; line-height: 3mm; text-align: center; }
  a { color: #155247; }
  blockquote { margin: 1mm 0 3mm; padding: 1.5mm 4mm; border-left: 2px solid #bbb; color: #444; font-style: italic; page-break-inside: avoid; }
  code, pre { font-family: Consolas, 'Courier New', monospace; font-size: 9pt; }
  pre { white-space: pre-wrap; background: #f5f5f5; padding: 3mm; border-radius: 1mm; }
  hr { border: 0; border-top: 1px solid #ddd; margin: 5mm 0; }
</style>
</head>
<body>
<section class="capa">
  <div>
    <p class="etapa">${escapeHtml(input.stageLabel)}</p>
    <h1>${escapeHtml(formalMeetingIds(title ?? input.fallbackTitle))}</h1>
    <p class="projeto">${escapeHtml(input.projectName)}</p>
  </div>
  <dl>
    <dt>Versão</dt><dd>${input.hash ? 'v' + input.version : 'Rascunho'}</dd>
    <dt>Data</dt><dd>${formalDate(input.exportedAt)}</dd>
    <dt>Situação</dt><dd>${approval}</dd>
    <dt>Commit</dt><dd>${input.hash ? escapeHtml(input.hash) : 'sem commit'}</dd>
  </dl>
</section>
<main>
${body}
</main>
</body>
</html>
`;
}
