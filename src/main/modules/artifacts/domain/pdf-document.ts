import type { PdfTemplate } from '../../../../shared/contracts';
import { documentTitle, listRuns, listTree, parseMarkdown, type Block, type Inline, type ListNode } from '../../../../shared/markdown';

/** O que vai na capa e no rodapé do PDF formal (ADR-0011). */
export interface PdfDocumentInput {
  projectName: string;
  stageLabel: string;
  /** Markdown do documento da etapa, ou os blocos já lidos (a mudança, com as palavras marcadas). */
  markdown: string | Block[];
  /** Nome do arquivo, para o título quando o documento não começa por um `#`. */
  fallbackTitle: string;
  /** Número da versão da etapa: quantos commits mexeram na pasta dela. */
  version: number;
  /** Commit da versão exportada, que prova o que foi aprovado. */
  hash: string | null;
  /** Data da exportação, ISO. */
  exportedAt: string;
  approval: { version: number; by: string; date: string } | null;
  /** O modelo da empresa; `logo` já é o data URI conferido. */
  template?: PdfTemplate;
  /** Documento sem versão nem aprovação (a pauta): só título, projeto e corpo, para caber numa página, com o texto como veio. */
  unversioned?: boolean;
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

function textHtml(text: string): string {
  return escapeHtml(text).replace(/\n/g, '<br>');
}

function words({ tag, segments }: NonNullable<Inline['words']>): string {
  return segments.map((s) => (s.changed ? `<${tag}>${textHtml(s.text)}</${tag}>` : textHtml(s.text))).join('');
}

/** `formal` troca o id de reunião pela data; sem ele, o texto sai como veio. */
function inline(parts: Inline[], formal: boolean): string {
  return parts
    .map((part) => {
      const html = partHtml(part, formal);
      // `del` é a palavra que saiu, no PDF da mudança.
      return part.del ? `<s>${html}</s>` : html;
    })
    .join('');
}

function partHtml(part: Inline, formal: boolean): string {
  const text = part.words ? words(part.words) : textHtml(formal ? formalMeetingIds(part.text) : part.text);
  const weight = (html: string) => (part.strong ? `<strong>${html}</strong>` : html);
  if (part.kind === 'code') return weight(`<code>${text}</code>`);
  if (part.kind === 'strong') return `<strong>${text}</strong>`;
  if (part.kind === 'em') return `<em>${text}</em>`;
  // No papel só o link de fora leva a algum lugar.
  const linked = (part.kind === 'link' || part.kind === 'image') && /^https?:\/\//i.test(part.href ?? '') ? `<a href="${escapeHtml(part.href ?? '')}">${text}</a>` : text;
  // A imagem não é baixada: no papel vai a descrição dela.
  if (part.kind === 'image') return weight(`Imagem: ${linked}`);
  // As notas do usuário (`==`) só têm cor na tela; no papel são texto do documento.
  return weight(linked);
}

function quote(blocks: Block[], formal: boolean): string {
  const [only] = blocks;
  if (blocks.length === 1 && only?.kind === 'paragraph') return `<blockquote>${inline(only.inline, formal)}</blockquote>`;
  // A margem do último bloco já faz o espaço de baixo.
  return `<blockquote style="padding-bottom:0">${blocks.map((inner) => block(inner, formal)).join('')}</blockquote>`;
}

/** O recuo de um nível de lista no papel. */
const LIST_INDENT_MM = 6;

function list(nodes: ListNode[], formal: boolean): string {
  return listRuns(nodes)
    .map(({ start, indent, nodes: items }) => {
      const nested = indent ? ` data-nivel="${indent}" style="margin-left:${indent * LIST_INDENT_MM}mm"` : '';
      if (start === null) return `<ul${nested}>${listItems(items, formal)}</ul>`;
      return `<ol${nested}${start === 1 ? '' : ` start="${start}"`}>${listItems(items, formal)}</ol>`;
    })
    .join('');
}

function listItems(nodes: ListNode[], formal: boolean): string {
  const items = nodes.map(({ item, checked, children }) => {
    const html = inline(item, formal) + (children.length ? list(children, formal) : '');
    return checked === null ? `<li>${html}</li>` : `<li class="tarefa"><span class="caixa">${checked ? '✓' : ''}</span>${html}</li>`;
  });
  return items.join('');
}

function row(cells: Inline[][], tag: 'th' | 'td', formal: boolean): string {
  return `<tr>${cells.map((cell) => `<${tag}>${inline(cell, formal)}</${tag}>`).join('')}</tr>`;
}

function block(b: Block, formal: boolean): string {
  switch (b.kind) {
    case 'heading':
      return `<h${Math.min(b.level + 1, 6)}>${inline(b.inline, formal)}</h${Math.min(b.level + 1, 6)}>`;
    case 'paragraph':
      return `<p>${inline(b.inline, formal)}</p>`;
    case 'list':
      return list(listTree(b), formal);
    case 'table':
      return `<table><thead>${row(b.header, 'th', formal)}</thead><tbody>${b.rows.map((cells) => row(cells, 'td', formal)).join('')}</tbody></table>`;
    case 'code':
      return `<pre>${escapeHtml(b.text)}</pre>`;
    case 'quote':
      return quote(b.blocks, formal);
    case 'rule':
      return '<hr>';
  }
}

function headingText(b: Block): string | null {
  return b.kind === 'heading' && b.level <= 2 ? b.inline.map((p) => p.text).join('').trim() : null;
}

/**
 * Ordena, renomeia e oculta as seções de nível 2. O que o modelo não cita vem depois do citado, na
 * ordem original; o que ele oculta volta em `omitted`, para o PDF avisar.
 */
function arrange(blocks: Block[], sections: PdfTemplate['sections'], render: (b: Block) => string): { html: string[]; omitted: string[] } {
  if (!sections.length) return { html: blocks.map(render), omitted: [] };
  const intro: Block[] = [];
  const parts: { title: string | null; blocks: Block[] }[] = [];
  for (const b of blocks) {
    const text = headingText(b);
    // Um `#` no meio do documento não é seção configurável, mas fecha a anterior: não some junto com ela.
    if (text !== null) parts.push({ title: b.kind === 'heading' && b.level === 2 ? text : null, blocks: [b] });
    else (parts.at(-1)?.blocks ?? intro).push(b);
  }
  const cited = sections.flatMap((section) => parts.filter((p) => p.title === section.title).map((part) => ({ part, section })));
  const rest = parts.filter((p) => !sections.some((s) => s.title === p.title));
  const html = intro.map(render);
  const omitted: string[] = [];
  for (const { part, section } of cited) {
    if (section.hidden) omitted.push(section.title);
    else if (section.name) html.push(`<h3>${escapeHtml(section.name)}</h3>`, ...part.blocks.slice(1).map(render));
    else html.push(...part.blocks.map(render));
  }
  html.push(...rest.flatMap((part) => part.blocks.map(render)));
  return { html, omitted: [...new Set(omitted)] };
}

/** Só o que o modelo pede: sem modelo, nada entra no HTML. */
function templateCss(template: PdfTemplate): string {
  const rules: string[] = [];
  if (template.logo) rules.push('.logo { display: block; max-width: 70mm; max-height: 22mm; margin: 0 0 6mm; }');
  if (template.company) rules.push('.empresa { font-size: 12pt; font-weight: 600; margin: 0 0 8mm; }');
  if (!template.cover) rules.push(...TOP_RULES);
  if (template.color)
    rules.push(
      `h2, h3, h4, .capa h1, .topo h1, .empresa { color: ${template.color}; }`,
      `h2, .capa dl, .topo { border-color: ${template.color}; }`,
    );
  return css(rules);
}

function css(rules: readonly string[]): string {
  return rules.map((rule) => `  ${rule}\n`).join('');
}

/** O cabeçalho do documento sem capa. */
const TOP_RULES = [
  '.topo { border-bottom: 1px solid #ccc; padding-bottom: 4mm; margin-bottom: 6mm; }',
  '.topo h1 { font-size: 20pt; line-height: 1.2; margin: 0 0 2mm; }',
  '.topo .projeto { color: #444; margin: 0 0 4mm; }',
  '.topo dl { display: grid; grid-template-columns: 30mm 1fr; gap: .5mm 4mm; margin: 0; font-size: 8.5pt; }',
  '.topo dt { color: #666; }',
  '.topo dd { margin: 0; }',
];

/** As palavras mudadas, como na tela: riscadas ou sublinhadas e em peso 600, para valer também em preto e branco. */
const WORD_RULES = [
  'del, ins { font-weight: 600; }',
  'del { background: #ececeb; text-decoration: line-through; }',
  'ins { background: #ddebe5; color: #155247; text-decoration: underline 1.2pt; text-underline-offset: 2pt; }',
];

/** Só no documento que tem tabela. O Chromium repete o cabeçalho quando ela passa de uma página. */
const TABLE_RULES = [
  'table { width: 100%; border-collapse: collapse; margin: 1mm 0 4mm; font-size: 9.5pt; line-height: 1.45; }',
  'th, td { padding: 1.5mm 3mm 1.5mm 0; border-bottom: 1px solid #ddd; text-align: left; vertical-align: top; overflow-wrap: anywhere; }',
  'th { border-bottom-color: #999; font-weight: 600; }',
  'tr { page-break-inside: avoid; }',
];

/** O marcador do nível, só no documento com sublista que uma linha em branco separou da lista de fora. */
const LEVEL_RULES = ['ul[data-nivel] { list-style-type: circle; }', 'ul[data-nivel]:not([data-nivel="1"]), [data-nivel] ul { list-style-type: square; }'];

/** Mais justo, para 15 itens e a marca caberem numa página. Vem depois do modelo, sem mexer em cor. */
const COMPACT_RULES = [
  'body { font-size: 10pt; line-height: 1.4; }',
  '.logo { max-height: 14mm; margin-bottom: 3mm; }',
  '.empresa { margin-bottom: 3mm; }',
  '.topo { padding-bottom: 3mm; margin-bottom: 4mm; }',
  '.topo h1 { font-size: 17pt; }',
  '.topo .projeto { margin: 0; }',
  'h3 { margin: 4mm 0 1.5mm; }',
  'li { overflow-wrap: anywhere; }',
];

function brand(template: PdfTemplate | undefined): string {
  if (!template) return '';
  const logo = template.logo ? `    <img class="logo" src="${escapeHtml(template.logo)}" alt="">\n` : '';
  return logo + (template.company ? `    <p class="empresa">${escapeHtml(template.company)}</p>\n` : '');
}

/** Rodapé de cada página, no formato do `footerTemplate` do Chromium. */
export function pdfFooter(input: Pick<PdfDocumentInput, 'projectName' | 'stageLabel' | 'version' | 'hash' | 'template' | 'unversioned'>): string {
  const version = input.unversioned ? '' : ` · ${input.hash ? 'v' + input.version : 'Rascunho'}`;
  const left = escapeHtml(`${input.projectName} · ${input.stageLabel}${version}`);
  const hash = input.hash ? ` · commit ${escapeHtml(input.hash.slice(0, 12))}` : '';
  const extra = input.template?.footer ? `${escapeHtml(input.template.footer)}<br>` : '';
  return `<div style="width:100%;padding:0 18mm;font:8px 'Segoe UI',Arial,sans-serif;color:#666;display:flex;justify-content:space-between">
<span>${extra}${left}${hash}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
}

/**
 * O documento da etapa como página HTML formal: capa (projeto, etapa, título, versão, data,
 * aprovação) e o corpo. Todo texto passa por `escapeHtml`: ele vem de agentes.
 */
export function pdfHtml(input: PdfDocumentInput): string {
  const marked = typeof input.markdown !== 'string';
  const blocks = typeof input.markdown === 'string' ? parseMarkdown(input.markdown) : input.markdown;
  const title = documentTitle(blocks);
  const { template } = input;
  const { html, omitted } = arrange(title ? blocks.slice(1) : blocks, template?.sections ?? [], (b) => block(b, !input.unversioned));
  const body = html.join('\n');
  const approval = input.approval
    ? `Aprovado por ${escapeHtml(input.approval.by)} em ${formalDate(input.approval.date)} (aprovação v${input.approval.version})`
    : 'Versão para aprovação';
  const heading = escapeHtml(formalMeetingIds(title ?? input.fallbackTitle));
  const left = omitted.length ? `\n    <dt>Seções omitidas</dt><dd>${omitted.map(escapeHtml).join(', ')}</dd>` : '';
  const facts = `  <dl>
    <dt>Versão</dt><dd>${input.hash ? 'v' + input.version : 'Rascunho'}</dd>
    <dt>Data</dt><dd>${formalDate(input.exportedAt)}</dd>
    <dt>Situação</dt><dd>${approval}</dd>
    <dt>Commit</dt><dd>${input.hash ? escapeHtml(input.hash) : 'sem commit'}</dd>${left}
  </dl>`;
  // Sem capa, versão, data, aprovação e commit vão para o topo da primeira página (ADR-0011).
  const front = input.unversioned
    ? `<header class="topo">
${brand(template)}  <h1>${heading}</h1>
  <p class="projeto">${escapeHtml(input.projectName)}</p>
</header>`
    : template && !template.cover
    ? `<header class="topo">
${brand(template)}  <h1>${heading}</h1>
  <p class="projeto">${escapeHtml(input.stageLabel)} · ${escapeHtml(input.projectName)}</p>
${facts}
</header>`
    : `<section class="capa">
  <div>
${brand(template)}    <p class="etapa">${escapeHtml(input.stageLabel)}</p>
    <h1>${heading}</h1>
    <p class="projeto">${escapeHtml(input.projectName)}</p>
  </div>
${facts}
</section>`;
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
  ul, ol { margin: 0 0 2.5mm; padding-left: ${LIST_INDENT_MM}mm; }
  li { margin: 0 0 1mm; }
  li.tarefa { list-style: none; position: relative; }
  .caixa { position: absolute; left: -5.5mm; top: .7mm; width: 3.4mm; height: 3.4mm; border: 1px solid #888; border-radius: .6mm; font-size: 7.5pt; line-height: 3mm; text-align: center; }
  a { color: #155247; }
  blockquote { margin: 1mm 0 3mm; padding: 1.5mm 4mm; border-left: 2px solid #bbb; color: #444; font-style: italic; page-break-inside: avoid; }
  code, pre { font-family: Consolas, 'Courier New', monospace; font-size: 9pt; }
  pre { white-space: pre-wrap; background: #f5f5f5; padding: 3mm; border-radius: 1mm; }
  hr { border: 0; border-top: 1px solid #ddd; margin: 5mm 0; }
${input.unversioned && !template ? css(TOP_RULES) : ''}${template ? templateCss(template) : ''}${input.unversioned ? css(COMPACT_RULES) : ''}${marked ? css(WORD_RULES) : ''}${blocks.some((b) => b.kind === 'table') ? css(TABLE_RULES) : ''}${/<[uo]l data-nivel=/.test(body) ? css(LEVEL_RULES) : ''}</style>
</head>
<body>
${front}
<main>
${body}
</main>
</body>
</html>
`;
}
