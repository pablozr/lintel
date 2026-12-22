import { describe, expect, it } from 'vitest';
import { documentTitle, parseInline, parseMarkdown } from './markdown';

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
