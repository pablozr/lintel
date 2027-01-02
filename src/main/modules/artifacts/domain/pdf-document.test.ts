import { describe, expect, it } from 'vitest';
import { changeBlocks } from './requirements-change';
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

  it('imprime a tabela com cabeçalho e a lista com os níveis dela', () => {
    const html = pdfHtml({ ...input, markdown: '| Peça | Nota |\n|---|---|\n| API | <b> |\n\n- um\n  - dentro\n- dois' });
    expect(html).toContain('<table><thead><tr><th>Peça</th><th>Nota</th></tr></thead><tbody><tr><td>API</td><td>&#60;b&#62;</td></tr></tbody></table>');
    expect(html).toContain('<ul><li>um<ul><li>dentro</li></ul></li><li>dois</li></ul>');
    expect(html).toContain('th, td {');
  });

  it('a lista numerada com marcadores dentro não recomeça a contagem, e começa no número escrito', () => {
    const html = pdfHtml({ ...input, markdown: '1. um\n   - dentro\n2. dois\n\nDepois:\n\n3. três\n4. quatro' });
    expect(html).toContain('<ol><li>um<ul><li>dentro</li></ul></li><li>dois</li></ol>');
    expect(html).toContain('<ol start="3"><li>três</li><li>quatro</li></ol>');
  });

  it.each([
    ['sublista inteira', '1. Preparar\n\n   1. Criar\n   2. Configurar\n\n2. Publicar', '<ol><li>Preparar</li></ol>\n<ol data-nivel="1" style="margin-left:6mm"><li>Criar</li><li>Configurar</li></ol>\n<ol start="2"><li>Publicar</li></ol>'],
    ['sublista que continua', '1. a\n   1. x\n\n   2. y\n\n2. b', '<ol><li>a<ol><li>x</li></ol></li></ol>\n<ol data-nivel="1" style="margin-left:6mm" start="2"><li>y</li></ol>\n<ol start="2"><li>b</li></ol>'],
    ['numerada dentro de marcador', '1. a\n   - p\n\n     1. q\n\n2. b', '<ol><li>a<ul><li>p</li></ul></li></ol>\n<ol data-nivel="2" style="margin-left:12mm"><li>q</li></ol>\n<ol start="2"><li>b</li></ol>'],
    ['volta de nível no mesmo bloco', '- a\n\n  - b\n- c', '<ul><li>a</li></ul>\n<ul data-nivel="1" style="margin-left:6mm"><li>b</li></ul><ul><li>c</li></ul>'],
  ])('depois de linha em branco a sublista mantém a contagem e o recuo: %s', (_, markdown, expected) => {
    expect(pdfHtml({ ...input, markdown })).toContain(expected);
  });

  it.each([
    ['riscado, sem a marca de palavra que saiu', '~~velho~~ novo', '<p><s>velho</s> novo</p>'],
    ['código e link com o peso do negrito', '**`a` [b](https://x.io)**', '<p><strong><code>a</code></strong><strong> </strong><strong><a href="https://x.io">b</a></strong></p>'],
    ['imagem sem baixar nada', '![tela <b>](https://x.io/a.png) ![](b.png)', '<p>Imagem: <a href="https://x.io/a.png">tela &#60;b&#62;</a> Imagem: b.png</p>'],
    ['citação dentro de citação', '> fora\n>> dentro', '<blockquote style="padding-bottom:0"><p>fora</p><blockquote>dentro</blockquote></blockquote>'],
    ['título sublinhado', 'Parte\n---\n\nfim', '<h3>Parte</h3>\n<p>fim</p>'],
  ])('leva ao papel o que o documento escreve: %s', (_, markdown, expected) => {
    expect(pdfHtml({ ...input, markdown })).toContain(expected);
  });

  it('uma lista com recuo sem fim não estoura a pilha', () => {
    const markdown = Array.from({ length: 3000 }, (_, i) => `${'  '.repeat(i)}- a`).join('\n');
    expect(pdfHtml({ ...input, markdown }).match(/<li>a/g)).toHaveLength(3000);
  });

  it.each([
    ['crase dupla', '| Nome | ``a`` | ``b`` | não |', ['Nome', 'a', 'b', 'não']],
    ['crase tripla', '| Nome | ```a``` | ```b``` | não |', ['Nome', 'a', 'b', 'não']],
    ['só crases', '| Nome | `` | `` | não |', ['Nome', '', '', 'não']],
    ['crase solta', '| Desconto | até 10` | acima de 10` | não |', ['Desconto', 'até 10', 'acima de 10', 'não']],
    ['barra no código do meio', '| x | `string | null` | b | não |', ['x', 'string | null', 'b', 'não']],
    ['barra no código do fim', '| x | a | b | `string | null` |', ['x', 'a', 'b', 'string | null']],
    ['barra escapada', '| x \\| y | `a \\| b` | c | não |', ['x | y', 'a | b', 'c', 'não']],
    ['linha curta', '| cpf | `string` |', ['cpf', 'string', '', '']],
  ])('no PDF, cada valor fica na sua coluna: %s', (_, row, expected) => {
    const html = pdfHtml({ ...input, markdown: '| Campo | Padrão | Limite | Obrigatório |\n|---|---|---|---|\n' + row });
    const values = [...html.matchAll(/<td>(.*?)<\/td>/g)].map((cell) => cell[1]!.replace(/<[^>]+>|`/g, '').trim());
    expect(values).toEqual(expected);
  });

  it('a mudança marca a palavra dentro da tabela, mesmo com uma linha a mais', () => {
    const snapshot = (rows: string) => ({ text: `| Perfil | Lança |\n|---|---|\n${rows}`, criteria: [] });
    const blocks = changeBlocks('Loja', { version: 1, by: 'Ana', date: '2026-12-17' } as never, {
      items: [{ id: 'RF-01', before: snapshot('| Gerente | nota <b> hoje |'), after: snapshot('| Gerente | nota <b> amanhã |\n| Caixa | nada |'), reason: '', speech: null }],
      others: [],
    } as never);
    const html = pdfHtml({ ...input, markdown: blocks });
    expect(html).toMatch(/<td>nota &#60;b&#62; <del>hoje<\/del><\/td>/);
    expect(html).toMatch(/<td>nota &#60;b&#62; <ins>amanhã<\/ins><\/td>/);
    expect(html.match(/<table>/g)).toHaveLength(2);
    expect(html.match(/<tr>/g)).toHaveLength(5);
  });

  it('lista com centenas de níveis ainda vira PDF', () => {
    const markdown = Array.from({ length: 400 }, (_, i) => `${'  '.repeat(i)}- n${i}`).join('\n');
    const html = pdfHtml({ ...input, markdown });
    expect(html.match(/<ul>/g)).toHaveLength(400);
    expect(html).toContain('n399');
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
