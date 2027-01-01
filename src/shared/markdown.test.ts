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
        [[{ kind: 'text', text: 'x' }], [{ kind: 'text', text: 'y | sobra' }]],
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

  it('tabela torta: a sobra fica na última célula, a falta vira vazio e `\\|` fica na célula', () => {
    const [table, after] = parseMarkdown('a | b\n:--|--:\n1 | 2 | 3 | | 4 |\nx \\| y\n1 | | 3\n1 | 2 | |\n\nfim');
    expect(table).toMatchObject({
      kind: 'table',
      rows: [[[{ text: '1' }], [{ text: '2 | 3 | 4' }]], [[{ text: 'x | y' }], []], [[{ text: '1' }], [{ text: '3' }]], [[{ text: '1' }], [{ text: '2' }]]],
    });
    expect(after).toMatchObject({ kind: 'paragraph' });
    for (const text of ['a | b\n---', 'a | b\n|---|', 'a | b', '| a |\n'])
      expect(parseMarkdown(text).map((b) => b.kind)).not.toContain('table');
  });

  it('a barra dentro de `código` não divide a célula, nem no cabeçalho', () => {
    const reason = 'Cliente estrangeiro não tem CPF; não bloquear a venda';
    const [table] = parseMarkdown('| Campo | `A|B` | Motivo |\n|---|---|---|\n| cpf | `string | null` | ' + reason + ' |\n| um ` solto | b | c |');
    expect(table).toMatchObject({
      kind: 'table',
      header: [[{ text: 'Campo' }], [{ kind: 'code', text: 'A|B' }], [{ text: 'Motivo' }]],
      rows: [[[{ text: 'cpf' }], [{ kind: 'code', text: 'string | null' }], [{ text: reason }]], [[{ text: 'um ` solto' }], [{ text: 'b' }], [{ text: 'c' }]]],
    });
  });

  it.each([
    ['crase dupla', '| Nome | ``a`` | ``b`` | não |', ['Nome', 'a', 'b', 'não']],
    ['crase tripla', '| Nome | ```a``` | ```b``` | não |', ['Nome', 'a', 'b', 'não']],
    ['só crases', '| Nome | `` | `` | não |', ['Nome', '', '', 'não']],
    ['só crases, sem espaço', '|Nome|``|``|não|', ['Nome', '', '', 'não']],
    ['crase solta nas duas', '| Desconto | até 10` | acima de 10` | não |', ['Desconto', 'até 10', 'acima de 10', 'não']],
    ['código com barra no meio', '| x | `string | null` | b | não |', ['x', 'string | null', 'b', 'não']],
    ['código com barra no fim', '| x | a | b | `string | null` |', ['x', 'a', 'b', 'string | null']],
    ['código folgado com barra', '| x | ` a | b ` | c | não |', ['x', 'a | b', 'c', 'não']],
    ['crase dupla com crase e barra dentro', '| x | ``a ` | b`` | c | não |', ['x', 'a  | b', 'c', 'não']],
    ['código que termina em contrabarra', '| x | `C:\\` | `D:\\` | não |', ['x', 'C:\\', 'D:\\', 'não']],
    ['barra escapada', '| x \\| y | `a \\| b` | c | não |', ['x | y', 'a | b', 'c', 'não']],
    // Nenhuma divisão fecha com o cabeçalho: vale a do GFM, a mesma que o GitHub mostra.
    ['linha curta com código', '| cpf | `string` |', ['cpf', 'string', '', '']],
    ['linha curta com barra escapada no código', '| cpf | `string \\| null` |', ['cpf', 'string | null', '', '']],
    ['linha curta com barra no código', '| cpf | `string | null` |', ['cpf', 'string', 'null', '']],
    ['linha comprida com barra no código', '| x | `a | b` | c | d | sobra |', ['x', 'a', 'b', 'c | d | sobra']],
  ])('cada valor fica na sua coluna: %s', (_, row, expected) => {
    const columns = (line: string) => {
      const [table] = parseMarkdown('| Campo | Padrão | Limite | Obrigatório |\n|---|---|---|---|\n' + line);
      // Sem as crases: aqui importa a coluna, não a marca.
      return table?.kind === 'table' ? table.rows[0]!.map((cell) => cell.map((part) => part.text).join('').replaceAll('`', '').trim()) : table;
    };
    expect(columns(row)).toEqual(expected);
  });

  it('o cabeçalho com crases em duas colunas continua cabeçalho', () => {
    expect(parseMarkdown('| ``a`` | ``b`` | 10` | 20` |\n|---|---|---|---|\n| 1 | 2 | 3 | 4 |')[0]).toMatchObject({ kind: 'table', rows: [[[{ text: '1' }], [{ text: '2' }], [{ text: '3' }], [{ text: '4' }]]] });
  });

  it('numa tabela sorteada, cada palavra sai na coluna em que entrou', () => {
    let seed = 11;
    const next = (size: number) => (seed = (seed * 48271) % 2147483647) % size;
    const plain = ['#', '`#`', '``#``', '```#```', '`# \\| #`', '# \\| #', '# `#` #', '**#**', '`#\\`'];
    // Crase solta e barra dentro de código na mesma linha não têm leitura única: cada linha sorteia um dos dois.
    const loose = [...plain, '#`', '`#', '``', '``# `'];
    const bars = [...plain, '`# | #`', '``# ` | #``'];
    for (let round = 0; round < 2000; round++) {
      let word = 0;
      const width = 2 + next(5);
      const rows = Array.from({ length: 3 }, () => {
        const short = !next(4);
        const shapes = short || next(2) ? loose : bars;
        return Array.from({ length: short ? 1 + next(width) : width }, () => shapes[next(shapes.length)]!.replaceAll('#', () => 'w' + word++ + 'w'));
      });
      const source = ['|' + 'c|'.repeat(width), '|' + '-|'.repeat(width), ...rows.map((row) => '| ' + row.join(' | ') + ' |')].join('\n');
      const [table] = parseMarkdown(source);
      const words = (text: string) => text.match(/w\d+w/g) ?? [];
      const expected = rows.map((row) => Array.from({ length: width }, (_, column) => words(row[column] ?? '')));
      expect(table?.kind === 'table' && table.rows.map((row) => row.map((cell) => words(cell.map((part) => part.text).join('')))), source).toEqual(expected);
    }
  });

  it('nenhuma linha de tabela perde texto, nem aos pedaços', () => {
    // Gerador fixo: a mesma sequência em toda execução.
    let seed = 7;
    const pick = <T>(from: T[]): T => from[(seed = (seed * 48271) % 2147483647) % from.length]!;
    for (let round = 0; round < 400; round++) {
      let word = 0;
      const line = () => Array.from({ length: 1 + (round % 7) }, () => pick(['|', ' | ', '`', '``', '\\|', '\\', '\\`', ' ']) + 'w' + word++ + 'w').join('');
      const source = ['a | b | c', '---|:-:|---', ...Array.from({ length: 4 }, () => 'x' + line() + pick(['', '|', '`', '\\', '\\|']))].join('\n');
      const blocks = parseMarkdown(source);
      const text = JSON.stringify(blocks);
      for (let n = 0; n < word; n++) expect(text, source).toContain('w' + n + 'w');
      const stream = createMarkdownStream();
      for (let end = 0; end <= source.length; end += 9) stream(source.slice(0, end));
      expect(stream(source)).toEqual(blocks);
    }
  });

  it('tabela com células demais para completar vira parágrafo, com o texto todo', () => {
    const columns = 300;
    const source = '|' + 'c|'.repeat(columns) + '\n|' + '-|'.repeat(columns) + '\n' + Array.from({ length: 300 }, (_, n) => 'linha' + n).join('\n');
    const blocks = parseMarkdown(source + '\n\nfim');
    expect(blocks.map((b) => b.kind)).toEqual(['paragraph', 'paragraph']);
    expect(blocks[0]).toEqual({ kind: 'paragraph', inline: [{ kind: 'text', text: source }] });
    // Uma tabela grande e preenchida continua tabela.
    expect(parseMarkdown('a | b\n-|-\n' + '1 | 2\n'.repeat(5000))[0]).toMatchObject({ kind: 'table' });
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
    for (const row of ['`'.repeat(size), '`a`'.repeat(size), 'x` |'.repeat(size), Array.from({ length: 400 }, (_, n) => '`'.repeat(n + 1) + 'a').join('|'), '` |'.repeat(size), '\\'.repeat(size), '|'.repeat(size)]) parseMarkdown('a | b\n-|-\n' + row);
    // Muitas colunas com muitas linhas curtas: completar as células cresceria com o quadrado do texto.
    parseMarkdown('c|'.repeat(4000) + '\n' + '-|'.repeat(4000) + '\n' + 'x\n'.repeat(4000));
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
