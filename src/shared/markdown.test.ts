import { describe, expect, it } from 'vitest';
import { createMarkdownStream, documentTitle, listTree, parseInline, parseMarkdown, type ListBlock } from './markdown';

describe('createMarkdownStream', () => {
  it('preserva os blocos terminados e não altera o resultado anterior', () => {
    const parse = createMarkdownStream();
    const source = '# Título\r\n\r\n- um\n  ';
    const before = parse(source);
    const after = parse(source + 'continua\n- dois');
    expect(after[0]).toBe(before[0]);
    expect(before).toEqual(parseMarkdown(source));
    expect(after).toEqual(parseMarkdown(source + 'continua\n- dois'));
  });

  it('equivale ao parse completo em cada corte, inclusive dentro de CRLF e de cercas', () => {
    const parse = createMarkdownStream();
    const source = [
      '## Ata', '', '- [x] **Ana**', '  continua', '- dois', ' ', '1. três', '',
      '```ts', 'a', '', '- b', '~~~', '', '```', '', '~~~', '', 'x', '~~~', '',
      '> um', '> dois', '', '<img onerror=alert(1)>', '', 'fim',
    ].join('\r\n');
    for (let i = 0; i <= source.length; i++) {
      const prefix = source.slice(0, i);
      expect(parse(prefix)).toEqual(parseMarkdown(prefix));
    }
    for (const value of [source.slice(0, 25), '## Outra\n\ntexto', '## Outra\n\nnovo', '', source]) {
      expect(parse(value)).toEqual(parseMarkdown(value));
    }
  });

  it('compara prefixos com linhas e tamanhos de entrega pseudoaleatórios', () => {
    let seed = 42;
    const pick = (limit: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 2 ** 32) * limit);
    };
    const lines = ['', '  ', '# A', '---', '> b', '1) c', '- [ ] d', '  e', '```js', '```', '~~~', '**f**', '🙂', '| a | b |', '|---|---|', '  - g'];
    const endings = ['\r', '\n', '\r\n'];
    const parse = createMarkdownStream();
    for (let run = 0; run < 30; run++) {
      const source = Array.from({ length: 50 }, () => lines[pick(lines.length)]! + endings[pick(3)]!).join('');
      let end = 0;
      while (end < source.length) {
        end += 1 + pick(24);
        const prefix = source.slice(0, end);
        expect(parse(prefix)).toEqual(parseMarkdown(prefix));
      }
    }
  });
});

describe('parseMarkdown', () => {
  it('separa títulos, parágrafos, listas, código, citação e régua', () => {
    const blocks = parseMarkdown(
      ['# Requisitos', '', 'Texto em', 'duas linhas.', '- um', '- dois', '  continua', '', '1. primeiro', '', '```ts', 'const a = 1;', '```', '> fala', '---'].join('\n'),
    );
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'list', 'list', 'code', 'quote', 'rule']);
    expect(blocks[1]).toEqual({ kind: 'paragraph', inline: [{ kind: 'text', text: 'Texto em duas linhas.' }] });
    expect(blocks[2]).toMatchObject({ ordered: false, items: [[{ text: 'um' }], [{ text: 'dois continua' }]] });
    expect(blocks[3]).toMatchObject({ ordered: true });
    expect(blocks[4]).toEqual({ kind: 'code', text: 'const a = 1;' });
    expect(documentTitle(blocks)).toBe('Requisitos');
  });

  it('lê as tarefas e a quebra de linha com dois espaços', () => {
    const [estado, tarefas] = parseMarkdown(['Estado: próxima  ', 'Depende de: nada', '', '- [ ] **T-01.** Criar', '- [x] Feito', '- comum'].join('\n'));
    expect(estado).toEqual({ kind: 'paragraph', inline: [{ kind: 'text', text: 'Estado: próxima\nDepende de: nada' }] });
    expect(tarefas).toMatchObject({ checked: [false, true, null], items: [[{ kind: 'strong', text: 'T-01.' }, { text: ' Criar' }], [{ text: 'Feito' }], [{ text: 'comum' }]] });
    expect(parseMarkdown('- um')[0]).not.toHaveProperty('checked');
  });

  it('lê a tabela com cabeçalho, completa a linha curta e respeita a barra escapada', () => {
    const [intro, table, after] = parseMarkdown(
      ['Escolhas:', '| Peça | Por quê |', '|:---|---:|', '| **API** | `a \\| b` |', '| Fila |', '| x | y | sobra |', '', 'Fim'].join('\n'),
    );
    expect(intro).toMatchObject({ kind: 'paragraph', inline: [{ text: 'Escolhas:' }] });
    expect(table).toEqual({
      kind: 'table',
      header: [[{ kind: 'text', text: 'Peça' }], [{ kind: 'text', text: 'Por quê' }]],
      rows: [
        [[{ kind: 'strong', text: 'API' }], [{ kind: 'code', text: 'a | b' }]],
        [[{ kind: 'text', text: 'Fila' }], []],
        [[{ kind: 'text', text: 'x' }], [{ kind: 'text', text: 'y' }]],
      ],
    });
    expect(after).toMatchObject({ kind: 'paragraph' });
    // Barra no meio da frase, sem a linha de traços com as mesmas colunas, continua texto.
    expect(parseMarkdown('a | b\n---').map((b) => b.kind)).toEqual(['paragraph', 'rule']);
    expect(parseMarkdown('| a | b |\n|---|').map((b) => b.kind)).toEqual(['paragraph']);
  });

  it('guarda o nível dos itens aninhados, e só quando há algum', () => {
    const [list] = parseMarkdown(['- um', '  - um.a', '    - fundo', '  - um.b', '- dois', ' - torto'].join('\n'));
    expect(list).toMatchObject({ kind: 'list', levels: [0, 1, 2, 1, 0, 0] });
    const tree = listTree(list as ListBlock);
    expect(tree.map((n) => n.children.length)).toEqual([2, 0, 0]);
    expect(tree[0]!.children[0]!.children[0]!.item).toEqual([{ kind: 'text', text: 'fundo' }]);
    expect(parseMarkdown('  - um\n  - dois')[0]).not.toHaveProperty('levels');
  });

  it('lista que começa recuada ainda aninha o que vem depois', () => {
    expect(parseMarkdown('  - um\n- dois\n  - dentro\n- três')[0]).toMatchObject({ levels: [0, 0, 1, 0] });
    expect(parseMarkdown('- um\n    - fundo\n  - meio')[0]).toMatchObject({ levels: [0, 1, 1] });
  });

  it('tabela torta: sobra é cortada, falta vira vazio e `\\|` fica na célula', () => {
    const [table, after] = parseMarkdown('a | b\n:--|--:\n1 | 2 | 3\nx \\| y\n\nfim');
    expect(table).toMatchObject({ kind: 'table', rows: [[[{ text: '1' }], [{ text: '2' }]], [[{ text: 'x | y' }], []]] });
    expect(after).toMatchObject({ kind: 'paragraph' });
    for (const text of ['a | b\n---', 'a | b\n|---|', 'a | b', '| a |\n'])
      expect(parseMarkdown(text).map((b) => b.kind)).not.toContain('table');
  });

  it('a tabela e a lista aninhada chegando aos pedaços terminam iguais ao texto inteiro', () => {
    const source = 'Antes\r\n\r\n| a | b |\r\n|---|---|\r\n| 1 | 2 |\r\n\r\n- um\r\n  - dentro\r\n\r\nfim';
    const stream = createMarkdownStream();
    for (let end = 0; end <= source.length; end++) expect(stream(source.slice(0, end))).toEqual(parseMarkdown(source.slice(0, end)));
  });

  it('linha enorme de espaços, traços ou barras não trava a leitura', () => {
    const size = 50_000;
    const start = performance.now();
    for (const next of [' '.repeat(size), ' '.repeat(size) + 'x', '-'.repeat(size) + 'x', '-|'.repeat(size) + 'x', '- '.repeat(size) + 'x', '-|' + ' '.repeat(size) + 'x'])
      parseMarkdown('a | b\n' + next);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('não interpreta HTML: fica como texto', () => {
    expect(parseMarkdown('<img src=x onerror=alert(1)>')).toEqual([
      { kind: 'paragraph', inline: [{ kind: 'text', text: '<img src=x onerror=alert(1)>' }] },
    ]);
  });
});

describe('parseInline', () => {
  it('reconhece código, negrito e itálico', () => {
    expect(parseInline('a `b` **c** *d* e')).toEqual([
      { kind: 'text', text: 'a ' },
      { kind: 'code', text: 'b' },
      { kind: 'text', text: ' ' },
      { kind: 'strong', text: 'c' },
      { kind: 'text', text: ' ' },
      { kind: 'em', text: 'd' },
      { kind: 'text', text: ' e' },
    ]);
  });

  it('desfaz só os escapes que o app grava', () => {
    expect(parseInline(String.raw`&lt;b> \[a](x) **c &lt; d** &amp;lt; 1\. \- \\ C:\pasta \`x\` e ` + '`&lt;`')).toEqual([
      { kind: 'text', text: '<b> [a](x) ' },
      { kind: 'strong', text: 'c < d' },
      { kind: 'text', text: ' &lt; 1. - \\ C:\\pasta `x` e ' },
      { kind: 'code', text: '&lt;' },
    ]);
  });

  it('separa o link do texto, com o destino como veio', () => {
    expect(parseInline('ADRs: [0001](../adr/0001-usar_o_banco.md), 2')).toEqual([
      { kind: 'text', text: 'ADRs: ' },
      { kind: 'link', text: '0001', href: '../adr/0001-usar_o_banco.md' },
      { kind: 'text', text: ', 2' },
    ]);
  });

  it('marca o texto das notas do usuário entre ==', () => {
    expect(parseInline('==Fechar o escopo== até sexta, `03:12`')).toEqual([
      { kind: 'mark', text: 'Fechar o escopo' },
      { kind: 'text', text: ' até sexta, ' },
      { kind: 'code', text: '03:12' },
    ]);
  });
});
