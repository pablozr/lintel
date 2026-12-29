import { describe, expect, it } from 'vitest';
import { createMarkdownStream, documentTitle, parseInline, parseMarkdown } from './markdown';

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
    const lines = ['', '  ', '# A', '---', '> b', '1) c', '- [ ] d', '  e', '```js', '```', '~~~', '**f**', '🙂'];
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
