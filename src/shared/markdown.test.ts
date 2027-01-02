import { describe, expect, it } from 'vitest';
import { createMarkdownStream, documentTitle, listRuns, listTree, parseInline, parseMarkdown, type ListBlock, type ListNode } from './markdown';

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
    const lines = ['', '  ', '# A', '---', '===', '> b', '> > ~~b~~', '> ```', '![b](https://a.b)', '1) c', '- [ ] d', '  e', '```js', '```', '~~~', '**f**', '🙂', '| a | b |', '|---|---|', '  - g'];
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
    const metadata = '---\ntitle: a\n---\n\n# A\nb\n---\n';
    for (let end = 0; end <= metadata.length; end++) expect(parse(metadata.slice(0, end))).toEqual(parseMarkdown(metadata.slice(0, end)));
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

/** A lista como a tela a desenha: `3(a b)` é uma lista numerada a partir de 3, `-(a b)` uma com marcadores. Cada `>` antes dela é um nível de recuo que vem de um bloco anterior. */
function drawn(source: string): string {
  const runs = (nodes: ListNode[]): string =>
    listRuns(nodes)
      .map((run) => `${'>'.repeat(run.indent)}${run.start ?? '-'}(${run.nodes.map((n) => n.item.map((p) => p.text).join('') + runs(n.children)).join(' ')})`)
      .join('');
  return parseMarkdown(source)
    .map((b) => (b.kind === 'list' ? runs(listTree(b)) : b.kind))
    .join(' ');
}

/** Os trechos em linha, curtos de ler: `code:x`, e só o texto quando não há marca. */
const inline = (source: string) => parseInline(source).map((p) => (p.kind === 'text' ? p.text : `${p.kind}:${p.text}${p.href === undefined ? '' : '>' + p.href}`));

describe('numeração das listas (CommonMark 5.2 e 5.3)', () => {
  it.each([
    ['sublista de marcadores entre os itens', '1. a\n   - x\n   - y\n2. b', '1(a-(x y) b)'],
    ['marcadores sem recuo entre os itens', '1. a\n- x\n2. b', '1(a) -(x) 2(b)'],
    ['parágrafo entre os itens', '1. a\n\n   texto\n\n2. b', '1(a) paragraph 2(b)'],
    ['código entre os itens', '1. a\n   ```\n   x\n   ```\n2. b', '1(a) code 2(b)'],
    ['começa em outro número', '3. a\n4. b', '3(a b)'],
    ['começa em zero', '0. a\n1. b', '0(a b)'],
    ['só o primeiro número vale', '1. a\n1. b\n7. c', '1(a b c)'],
    ['linha em branco não recomeça', '1. a\n\n1. b\n\n1. c', '1(a) 2(b) 3(c)'],
    ['números dentro de marcadores', '- a\n  1. x\n  2. y\n- b', '-(a1(x y) b)'],
    ['a de dentro começa em outro número', '1. a\n   4. x\n   5. y\n2. b', '1(a4(x y) b)'],
    ['dois tipos no mesmo nível de dentro', '- a\n  1. x\n  - m\n  2. y', '-(a1(x)-(m)2(y))'],
    ['três níveis', '1. a\n   - x\n     1. fundo\n   - y\n2. b', '1(a-(x1(fundo) y) b)'],
    ['recuo que não chega ao texto do item', '10. a\n  - x\n11. b', '10(a) -(x) 11(b)'],
    ['número com mais de nove dígitos é texto', '1234567890. a', 'paragraph'],
    ['sublista depois de linha em branco tem a contagem dela', '1. a\n\n   1. x\n   2. y\n\n2. b', '1(a) >1(x y) 2(b)'],
    ['a sublista continua depois de outra linha em branco, e a de fora retoma', '1. a\n   1. x\n\n   2. y\n\n2. b', '1(a1(x)) >2(y) 2(b)'],
    ['números dentro dos marcadores de dentro', '1. a\n   - p\n\n     1. q\n\n2. b', '1(a-(p)) >>1(q) 2(b)'],
    ['a de fora retoma sem linha em branco', '1. a\n\n   1. x\n   2. y\n2. b\n   1. z\n3. c', '1(a) >1(x y) 2(b1(z) c)'],
    ['a de fora retoma com todos os números iguais', '1. a\n\n   1. x\n   1. y\n\n1. b\n\n   1. z\n\n1. c', '1(a) >1(x y) 2(b) >1(z) 3(c)'],
    ['volta dois níveis', '1. a\n\n   1. x\n\n      1. m\n      2. n\n\n2. b\n\n   1. z', '1(a) >1(x) >>1(m n) 2(b) >1(z)'],
    ['volta um nível de cada vez', '1. a\n\n   1. x\n\n      1. m\n\n   2. y\n\n2. b', '1(a) >1(x) >>1(m) >2(y) 2(b)'],
    ['recuo por tabulação', '1. a\n\n\t1. x\n\t2. y\n\n2. b', '1(a) >1(x y) 2(b)'],
    ['marcadores depois de linha em branco, entre os itens', '1. a\n\n   - p\n   - q\n\n2. b', '1(a) >-(p q) 2(b)'],
    ['marcadores que continuam depois de linha em branco', '1. a\n   - p\n\n   - q\n\n2. b', '1(a-(p)) >-(q) 2(b)'],
    ['volta ao nível de fora no mesmo bloco', '- a\n\n  - b\n- c', '-(a) >-(b)-(c)'],
    ['volta dois níveis no mesmo bloco', '- a\n  - b\n\n    - c\n  - d\n- e', '-(a-(b)) >>-(c)>-(d)-(e)'],
    ['a contagem continua depois de um nível mais fundo', '- a\n  1. x\n\n     - m\n  1. y\n  1. z\n- b', '-(a1(x)) >>-(m) >2(y z) -(b)'],
    ['aninha dentro do bloco recuado', '- a\n\n  - b\n    - c\n\n    - d', '-(a) >-(b-(c)) >>-(d)'],
    ['depois de um parágrafo, a de dentro não conta para a de fora', '1. a\n\n   texto\n\n   1. x\n   2. y\n\n2. b', '1(a) paragraph 1(x y) 2(b)'],
  ])('%s', (_, source, expected) => {
    expect(drawn(source)).toBe(expected);
    const stream = createMarkdownStream();
    for (let end = 0; end <= source.length; end++) expect(stream(source.slice(0, end))).toEqual(parseMarkdown(source.slice(0, end)));
  });

  it('recuo sem fim para de aprofundar, sem perder item', () => {
    const list = parseMarkdown(Array.from({ length: 1500 }, (_, i) => `${'  '.repeat(i)}- a`).join('\n'))[0] as ListBlock;
    expect(list.items).toHaveLength(1500);
    expect(Math.max(...list.levels!)).toBe(499);
  });

  it('abaixo do décimo nível os itens ficam lado a lado, cada um com o número dele', () => {
    const at = (level: number, text: string) => `${'   '.repeat(level)}1. ${text}`;
    const source = [...Array.from({ length: 10 }, (_, i) => at(i, `n${i}`)), at(10, 'x'), at(11, 'm'), at(10, 'y'), at(9, 'z'), at(8, 'w')].join('\n');
    expect(drawn(source)).toContain('1(n81(n9)1(x)1(m)2(y)2(z) w)');
  });

  it('a caixa de tarefa continua no item dela com listas misturadas', () => {
    expect(parseMarkdown('1. [x] a\n   - [ ] b\n2. c')[0]).toMatchObject({ checked: [true, false, null], levels: [0, 1, 0], numbers: [1, null, 2] });
  });
});

describe('a posição dos blocos, onde a revisão ancora o comentário', () => {
  it('não muda num documento que já aparecia certo', () => {
    const source = [
      '# Ata', '', 'Texto em', 'duas linhas.', '- um', '  - um.a', '- dois', '  continua', '', '- três', '', '1. a', '2. b', '- solto', '', '```ts', 'x', '', 'y', '```',
      '> fala', '> fala', '---', '| a | b |', '|---|---|', '| 1 | 2 |', '', '- [ ] tarefa', '~~~', 'z', '~~~', 'fim',
    ].join('\n');
    // A lista de tipos e de itens foi tirada do leitor anterior a esta mudança.
    expect(parseMarkdown(source).map((b) => (b.kind === 'list' ? `list ${b.items.length}` : b.kind))).toEqual([
      'heading', 'paragraph', 'list 3', 'list 1', 'list 2', 'list 1', 'code', 'quote', 'rule', 'table', 'list 1', 'code', 'paragraph',
    ]);
  });
});

describe('cercas de código (CommonMark 4.5)', () => {
  it.each([
    ['a cerca maior guarda a menor', '````md\n```\nx\n```\n````\nfim', ['```\nx\n```', 'paragraph']],
    ['a cerca com texto depois não fecha', '```\na\n``` b\nc\n```', ['a\n``` b\nc']],
    ['o recuo da cerca sai das linhas', '  ```\n  a\n    b\n c\n  ```', ['a\n  b\nc']],
    ['crases com fecho na mesma linha são código em linha', '```x``` e\nfim', ['paragraph']],
  ])('%s', (_, source, expected) => {
    expect(parseMarkdown(source).map((b) => (b.kind === 'code' ? b.text : b.kind))).toEqual(expected);
  });
});

describe('marcas em linha, como no CommonMark', () => {
  it.each([
    // 6.1, código
    ['``a ` b``', ['code:a ` b']],
    ['use `` ` `` aqui', ['use ', 'code:`', ' aqui']],
    ['` a ` e `  `', ['code:a', ' e ', 'code:  ']],
    ['``a` b', ['``a` b']],
    ['`**a**` e `[x](y)`', ['code:**a**', ' e ', 'code:[x](y)']],
    ['**a `b** c`', ['**a ', 'code:b** c']],
    // 6.2, ênfase
    ['campo snake_case_name e ação_de_teste', ['campo snake_case_name e ação_de_teste']],
    ['ac\u0327a\u0303_de_a\u0301', ['ac\u0327a\u0303_de_a\u0301']],
    ['"*é*", (**à**), _ó_.', ['"', 'em:é', '", (', 'strong:à', '), ', 'em:ó', '.']],
    ['***a***', ['strong:a']],
    ['**a *b* c**', ['strong:a b c']],
    ['*a **b** c*', ['em:a ', 'strong:b', 'em: c']],
    ['**5*3**', ['strong:5*3']],
    ['2 * 3 * 4 e 2 ** 3 ** 4', ['2 * 3 * 4 e 2 ** 3 ** 4']],
    ['x*(y+1)*z', ['x*(y+1)*z']],
    ['**`GET /x`** e **use `y` já**', ['code:GET /x', ' e ', 'strong:use ', 'code:y', 'strong: já']],
    ['==nota **forte** a=b==, se a == b == c', ['mark:nota forte a=b', ', se a == b == c']],
    // O CommonMark deixaria os asteriscos à mostra; o app já mostrava negrito, e continua.
    ['**Nota:**texto', ['strong:Nota:', 'texto']],
    // 6.3, links
    ['[a](b_(c).md)', ['link:a>b_(c).md']],
    ['[a](https://x.io/w_(d) "Título")', ['link:a>https://x.io/w_(d)']],
    ['[a](<b c.md>) [b](c\\).md)', ['link:a>b c.md', ' ', 'link:b>c).md']],
    ['[a [1]](b) e [x [y](z)', ['link:a [1]>b', ' e [x ', 'link:y>z']],
    ['**Ver [`ADR` *1*](x.md)**', ['strong:Ver ', 'link:ADR 1>x.md']],
    ['[a](b c) [a](b(c) [a]()', ['[a](b c) [a](b(c) [a]()']],
    // 2.4, escapes
    ['\\[a\\]\\(b\\) \\*c\\* C:\\pasta Ctrl+\\,', ['[a](b) *c* C:\\pasta Ctrl+\\,']],
  ])('%s', (source, expected) => {
    expect(inline(source)).toEqual(expected);
  });

  it('HTML dentro das marcas fica como texto, e o destino do link sai como veio', () => {
    expect(inline('**<img onerror=x>** [a](javascript:alert(1))')).toEqual(['strong:<img onerror=x>', ' ', 'link:a>javascript:alert(1)']);
  });

  it('marcas repetidas aos milhares não travam a leitura nem somem', () => {
    const size = 50_000;
    const times = (piece: string) => piece.repeat(Math.ceil(size / piece.length));
    const literal = ['[', '*', '_', '`', '=', '![', '](', '[a](', '[a](b "', '*a ', '_a ', '`` ` '].map(times);
    const nested = [times('[a') + '](' + times('x'), times('*a') + times('b*'), times('**a ') + times('b_'), times('_a ') + times('b* '), times('[') + times(']'), times('[a](b') + times(')'), times('(') + '[a](' + times('('), '` ' + times('a') + '`', '- ' + times(' ') + 'a\u2028b', '# ' + times(' ') + 'a\u2028b'];
    const start = performance.now();
    parseInline('['.repeat(5 * size));
    for (const text of literal.slice(0, 7)) expect(parseInline(text)).toEqual([{ kind: 'text', text }]);
    for (const text of [...literal, ...nested]) expect(parseMarkdown(text).length).toBe(1);
    // Folga dos dois lados: em tempo linear tudo leva uma fração de segundo; em tempo quadrático, só os 250 mil `[` passam de 30 s.
    expect(performance.now() - start).toBeLessThan(10_000);
  });
});

describe('o que se escreve fora do básico', () => {
  const kinds = (source: string) => parseMarkdown(source).map((b) => (b.kind === 'heading' ? `h${b.level}` : b.kind));

  it('riscado só com dois tis, e ele não some dentro do negrito nem do link', () => {
    expect(parseInline('a ~~b~~ c')).toEqual([{ kind: 'text', text: 'a ' }, { kind: 'text', text: 'b', del: true }, { kind: 'text', text: ' c' }]);
    expect(parseInline('~~**a** [b](c.md)~~')).toEqual([{ kind: 'strong', text: 'a', del: true }, { kind: 'text', text: ' ', del: true }, { kind: 'link', text: 'b', href: 'c.md', del: true }]);
    for (const text of ['de ~5 a ~10 min', 'a ~~~b~~~ c', '~~aberto', 'x ~~ y ~~ z']) expect(parseInline(text), text).toEqual([{ kind: 'text', text }]);
    expect(parseInline('\\~\\~a\\~\\~')).toEqual([{ kind: 'text', text: '~~a~~' }]);
  });

  it('código e link dentro do negrito guardam o peso', () => {
    expect(parseInline('**use `y` e [z](z.md)** `w`')).toEqual([
      { kind: 'strong', text: 'use ' }, { kind: 'code', text: 'y', strong: true }, { kind: 'strong', text: ' e ' },
      { kind: 'link', text: 'z', href: 'z.md', strong: true }, { kind: 'text', text: ' ' }, { kind: 'code', text: 'w' },
    ]);
  });

  it('imagem é imagem, com a descrição ou o endereço, e dentro de um link é o texto dele', () => {
    expect(parseInline('veja ![a **tela**](x.png "t")!')).toEqual([{ kind: 'text', text: 'veja ' }, { kind: 'image', text: 'a tela', href: 'x.png' }, { kind: 'text', text: '!' }]);
    expect(parseInline('![](a.png)')).toEqual([{ kind: 'image', text: 'a.png', href: 'a.png' }]);
    expect(parseInline(`![](data:image/png;base64,${'A'.repeat(50)})`)[0]!.text).toBe('sem descrição');
    expect(parseInline('[![CI](b.svg)](https://x.io)')).toEqual([{ kind: 'link', text: 'CI', href: 'https://x.io' }]);
    expect(parseInline('\\![a](b)')).toEqual([{ kind: 'text', text: '\\!' }, { kind: 'link', text: 'a', href: 'b' }]);
    expect(parseInline('![sem destino]')).toEqual([{ kind: 'text', text: '![sem destino]' }]);
  });

  it('os metadados no topo, entre traços, não viram título', () => {
    expect(kinds('---\ntitle: Visão\nstatus: ok\n---\n\n# Visão')).toEqual(['rule', 'paragraph', 'rule', 'h1']);
    expect(kinds('\n---\r\ntitle: x\r\n---\r\nOutro\r\n---')).toEqual(['rule', 'paragraph', 'rule', 'h2']);
    expect(kinds('---\n\nOutro\n---')).toEqual(['rule', 'h2']);
    expect(kinds('a\n\n---\nOutro\n---')).toEqual(['paragraph', 'rule', 'h2']);
  });

  it('título sublinhado, com uma ou mais linhas; o que não é título segue como era', () => {
    expect(parseMarkdown('Visão\ndo portal\n===\n\nOutro\n---\nfim')).toEqual([
      { kind: 'heading', level: 1, inline: [{ kind: 'text', text: 'Visão do portal' }] },
      { kind: 'heading', level: 2, inline: [{ kind: 'text', text: 'Outro' }] },
      { kind: 'paragraph', inline: [{ kind: 'text', text: 'fim' }] },
    ]);
    expect(kinds('a\n\n---')).toEqual(['paragraph', 'rule']);
    expect(kinds('===\na')).toEqual(['paragraph']);
    expect(kinds('- a\n---')).toEqual(['list', 'rule']);
    expect(kinds('> a\n---')).toEqual(['quote', 'rule']);
    expect(kinds('a\n- - -')).toEqual(['paragraph', 'rule']);
    // Um traço só é o começo de um item que a IA ainda está escrevendo.
    expect(kinds('a\n-')).toEqual(['paragraph']);
  });

  it('a citação guarda níveis, parágrafos e listas', () => {
    const text = (value: string) => ({ kind: 'paragraph', inline: [{ kind: 'text', text: value }] });
    expect(parseMarkdown('> um\n> um\n>\n> dois\n>> três\n>> - item')).toEqual([
      { kind: 'quote', blocks: [text('um um'), text('dois'), { kind: 'quote', blocks: [text('três'), { kind: 'list', ordered: false, items: [[{ kind: 'text', text: 'item' }]] }] }] },
    ]);
  });

  it('citação funda demais aparece inteira e não estoura a pilha', () => {
    const source = `${'>'.repeat(50_000)} fim`;
    let depth = 0;
    let [block] = parseMarkdown(source);
    for (; block?.kind === 'quote'; [block] = block.blocks) depth++;
    expect(depth).toBe(10);
    expect(block?.kind === 'paragraph' && block.inline[0]!.text).toBe(`${'>'.repeat(49_990)} fim`);
  });

  it.each(['~~', '~~a', 'a~~ ', '![', '![a](', '![a](b)', '> > ', 'a\n===\n', '**`a`'])('continua linear com %j repetido', (piece) => {
    const source = piece.repeat(40_000);
    const start = performance.now();
    parseMarkdown(source);
    expect(performance.now() - start).toBeLessThan(3_000);
  });
});
