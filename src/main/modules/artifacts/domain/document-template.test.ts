import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { emptyTemplate, logoDataUri, logoType, MAX_LOGO_BYTES, parseTemplate, templateYaml } from './document-template';
import { pdfFooter, pdfHtml, type PdfDocumentInput } from './pdf-document';

export const input: PdfDocumentInput = {
  projectName: 'Portal do Cliente',
  stageLabel: 'Requisitos',
  markdown:
    '# Requisitos do portal\n\nIntrodução.\n\n## Funcionais\n\n### RF-01 Boleto\n\nEnviar o **boleto**.\n\n- [x] por e-mail\n\n## Não funcionais\n\nResponder em 2 s.\n\n## Fora do escopo\n\n> "Fala" (2026-12-17-1430, 00:12)',
  fallbackTitle: 'requisitos',
  version: 3,
  hash: 'abcdef1234567890',
  exportedAt: '2026-12-18T10:00:00',
  approval: { version: 2, by: 'Ana', date: '2026-12-17T15:00:00' },
};

describe('PDF sem modelo', () => {
  // O arquivo foi gerado com o pdf-document.ts anterior ao modelo (commit 74adaee).
  it('sai byte a byte como antes', () => {
    const before = readFileSync(new URL('./pdf-document.base.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    expect(`${pdfHtml(input)}<!-- rodapé -->\n${pdfFooter(input)}\n`).toBe(before);
  });
});

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const withTemplate = (yaml: string, changes: Partial<PdfDocumentInput> = {}) => ({ ...input, ...changes, template: parseTemplate(yaml) });
const headings = (html: string) => [...html.matchAll(/<h3>(.*?)<\/h3>/g)].map((m) => m[1]);

describe('modelo/documento.yaml', () => {
  it('lê todos os campos, com CRLF e BOM, e volta igual depois de gravado', () => {
    const source = '\uFEFFempresa: ACME\r\nlogotipo: logo da acme.PNG\r\ncor: "#1a5fb4"\r\ncapa: não\r\nrodape: Confidencial\r\nsecoes:\r\n  - titulo: Funcionais\r\n    nome: O que faz\r\n  - titulo: Fora do escopo\r\n    ocultar: sim\r\n';
    const template = parseTemplate(source);
    expect(template).toEqual({
      company: 'ACME', logo: 'logo da acme.PNG', color: '#1a5fb4', cover: false, footer: 'Confidencial',
      sections: [{ title: 'Funcionais', name: 'O que faz', hidden: false }, { title: 'Fora do escopo', name: '', hidden: true }],
    });
    expect(parseTemplate(templateYaml(template))).toEqual(template);
    expect(parseTemplate('')).toEqual(emptyTemplate());
    expect(parseTemplate(templateYaml(emptyTemplate()))).toEqual(emptyTemplate());
  });

  it.each([
    ['empresa: [a]', 'empresa: escreva um texto'],
    ['empresa: |\n  a\n  b', 'empresa: escreva numa linha só'],
    [`rodape: ${'x'.repeat(121)}`, 'rodape: use até 120 caracteres'],
    ['cor: azul', 'cor: use uma cor'],
    ['cor: "#fff;} body{display:none"', 'cor: use uma cor'],
    ['capa: talvez', 'capa: use sim ou não'],
    ['fonte: Arial', 'o app não conhece: fonte'],
    ['secoes: Funcionais', 'secoes: escreva uma lista'],
    ['secoes: [{ titulo: A, cor: x }]', 'secoes.0: o app não conhece: cor'],
    ['secoes: [{ nome: B }]', 'secoes.0.titulo'],
    ['secoes: [{ titulo: A }, { titulo: A }]', 'secoes.1.titulo: a seção "A" aparece duas vezes'],
    ['- a', 'arquivo:'],
    ['empresa: "aberto', 'não é um YAML válido'],
  ])('recusa %j dizendo o campo', (source, message) => {
    expect(() => parseTemplate(source)).toThrow(message);
  });

  it.each(['../logo.png', '..\\logo.png', 'sub/logo.png', 'C:\\logo.png', 'C:logo.png', '/etc/logo.png', '\\\\servidor\\x.png', 'logo.svg', 'logo'])(
    'recusa o logotipo %j',
    (name) => {
      expect(() => parseTemplate(`logotipo: '${name}'`)).toThrow('logotipo:');
    },
  );

  it('só aceita PNG ou JPEG pelos bytes, até 1 MB', () => {
    expect(logoType(PNG)).toBe('png');
    expect(logoType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(logoDataUri(PNG)).toBe(`data:image/png;base64,${Buffer.from(PNG).toString('base64')}`);
    expect(() => logoDataUri(new TextEncoder().encode('<svg onload="x()"/>'))).toThrow('não é uma imagem');
    const big = new Uint8Array(MAX_LOGO_BYTES + 1);
    big.set(PNG);
    expect(() => logoDataUri(big)).toThrow('passa de 1 MB');
  });
});

describe('PDF com modelo', () => {
  it('um modelo vazio não muda o HTML', () => {
    expect(pdfHtml({ ...input, template: emptyTemplate() })).toBe(pdfHtml(input));
    expect(pdfFooter({ ...input, template: emptyTemplate() })).toBe(pdfFooter(input));
  });

  it('põe logotipo, empresa, cor e rodapé, e mantém versão, data, aprovação e commit', () => {
    const template = { ...parseTemplate('empresa: ACME\ncor: "#1a5fb4"\nrodape: Confidencial'), logo: logoDataUri(PNG) };
    const html = pdfHtml({ ...input, template });
    expect(html).toContain('<img class="logo" src="data:image/png;base64,');
    expect(html).toContain('<p class="empresa">ACME</p>');
    expect(html).toContain('color: #1a5fb4');
    expect(html).toContain('<section class="capa">');
    expect(pdfFooter({ ...input, template })).toContain('Confidencial<br>Portal do Cliente · Requisitos · v3 · commit abcdef123456');
  });

  it('sem capa, as informações vão para o topo da primeira página', () => {
    const html = pdfHtml(withTemplate('capa: não'));
    expect(html).not.toContain('<section class="capa">');
    const header = /<header class="topo">[\s\S]*<\/header>/.exec(html)?.[0] ?? '';
    for (const fact of ['<dd>v3</dd>', '18 de dezembro de 2026', 'Aprovado por Ana', input.hash!]) expect(header).toContain(fact);
  });

  it('ordena e renomeia; o que não é citado vem depois, na ordem original', () => {
    const html = pdfHtml(withTemplate('secoes:\n  - { titulo: Não funcionais, nome: Qualidade }\n  - { titulo: Não existe, ocultar: sim }'));
    expect(headings(html)).toEqual(['Qualidade', 'Funcionais', 'Fora do escopo']);
    expect(html).not.toContain('Seções omitidas');
    expect(html.indexOf('Introdução.')).toBeLessThan(html.indexOf('Qualidade'));
    // As subseções acompanham a seção.
    expect(html.indexOf('<h4>RF-01 Boleto</h4>')).toBeGreaterThan(html.indexOf('<h3>Funcionais</h3>'));
  });

  it.each(['', '\ncapa: não'])('avisa na primeira página o que foi ocultado%j', (cover) => {
    const html = pdfHtml(withTemplate(`secoes:\n  - { titulo: Funcionais, ocultar: sim }${cover}`));
    expect(html).not.toContain('RF-01');
    expect(html).not.toContain('<strong>boleto</strong>');
    expect(html.slice(0, html.indexOf('<main>'))).toContain('<dt>Seções omitidas</dt><dd>Funcionais</dd>');
  });

  it('um título repetido no documento é tratado junto, sem perder nada', () => {
    const markdown = '# T\n\n## A\n\num\n\n## B\n\ndois\n\n## A\n\ntrês\n\n# Anexo\n\nquatro';
    const html = pdfHtml(withTemplate('secoes: [{ titulo: B }, { titulo: A }]', { markdown }));
    const order = ['dois', 'um', 'três', 'quatro'].map((word) => html.indexOf(`<p>${word}</p>`));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBeGreaterThan(0);
  });

  it('escapa todo texto do modelo, no HTML e no rodapé', () => {
    const attack = '"><script>x()</script><span class="title">';
    const template = { company: attack, color: '', footer: attack, cover: true, logo: null, sections: [{ title: 'Funcionais', name: attack, hidden: false }, { title: attack, name: '', hidden: true }] };
    const markdown = `${input.markdown}\n\n## ${attack}\n\nfim`;
    const html = pdfHtml({ ...input, markdown, template });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<span class="title">');
    expect(html).toContain('<dt>Seções omitidas</dt><dd>&#34;&#62;&#60;script');
    const footer = pdfFooter({ ...input, template });
    expect(footer).not.toContain('<script>');
    expect(footer).not.toContain('class="title"');
  });
});
