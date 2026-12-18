import { describe, expect, it } from 'vitest';
import { formalDate, formalMeetingIds, pdfFooter, pdfHtml, type PdfDocumentInput } from './pdf-document';

const input: PdfDocumentInput = {
  projectName: 'Portal do Cliente',
  stageLabel: 'Requisitos',
  markdown: '# Requisitos do portal\n\n## RF-01 <script>\n\nO sistema deve **enviar** ==nota== o boleto.\n\n> "Fala" (2026-12-17-1430, 00:12)',
  fallbackTitle: 'requisitos',
  version: 3,
  hash: 'abcdef1234567890',
  exportedAt: '2026-12-18T10:00:00',
  approval: { version: 2, by: 'Ana <Cliente>', date: '2026-12-17T15:00:00' },
};

describe('pdf-document', () => {
  it('escreve a data por extenso e o id da reunião como data', () => {
    expect(formalDate('2026-12-17T15:00:00')).toBe('17 de dezembro de 2026');
    expect(formalMeetingIds('na 2026-12-17-1430-2')).toBe('na 17/12/2026, 14:30');
  });

  it('monta a capa com título, versão, data, aprovação e commit', () => {
    const html = pdfHtml(input);
    expect(html).toContain('<h1>Requisitos do portal</h1>');
    expect(html).toContain('<dd>v3</dd>');
    expect(html).toContain('<dd>18 de dezembro de 2026</dd>');
    expect(html).toContain('Aprovado por Ana &#60;Cliente&#62; em 17 de dezembro de 2026 (aprovação v2)');
    expect(html).toContain('<dd>abcdef1234567890</dd>');
  });

  it('desce os títulos um nível, escapa o texto dos agentes e tira a marca das notas', () => {
    const html = pdfHtml(input);
    expect(html).toContain('<h3>RF-01 &#60;script&#62;</h3>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('O sistema deve <strong>enviar</strong> nota o boleto.');
    expect(html).toContain('17/12/2026, 14:30');
  });

  it('sem título nem aprovação, usa o nome do arquivo e pede aprovação', () => {
    const html = pdfHtml({ ...input, markdown: 'Só texto.', approval: null, hash: null });
    expect(html).toContain('<h1>requisitos</h1>');
    expect(html).toContain('Versão para aprovação');
    expect(html).toContain('sem commit');
  });

  it('põe projeto, etapa, versão e commit no rodapé', () => {
    const footer = pdfFooter(input);
    expect(footer).toContain('Portal do Cliente · Requisitos · v3 · commit abcdef123456');
    expect(footer).toContain('class="pageNumber"');
  });
});
