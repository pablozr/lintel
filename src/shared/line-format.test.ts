import { describe, expect, it } from 'vitest';
import type { DiffFile, DiffLine } from './contracts';
import { formatDiff, type ShownLine } from './line-format';

const diff = (source: string, path = 'a.md'): DiffFile => ({
  path,
  change: 'mudou',
  lines: source.split('\n').map((line): DiffLine => (line === '⋯' ? { kind: 'salto', text: '' } : { kind: line.startsWith('+') ? 'entrou' : line.startsWith('-') ? 'saiu' : 'igual', text: line.slice(1) })),
});
/** Uma linha como ela se lê: o formato entre parênteses angulares e o que mudou entre chaves. */
const read = ({ shape, quote, cells }: ShownLine) =>
  `${shape === 'text' ? '' : shape + ' '}${quote ? 'cita ' : ''}${cells
    .map((cell) => cell.map((p) => {
      const text = p.segments.map((s) => (s.changed ? `{${s.text}}` : s.text)).join('');
      const kind = [p.kind === 'text' ? '' : p.kind, p.strong && 'strong', p.del && 'del'].filter(Boolean).join('+');
      return kind ? `<${kind} ${text}>` : text;
    }).join(''))
    .join(' | ')}`;
const shown = (source: string, path?: string) => formatDiff([diff(source, path)])[0]!.lines.map(read);

describe('a linha da comparação', () => {
  it('sai formatada, sem a sintaxe', () => {
    expect(shown(' ## Regras ##\n - **RF-01** usa `x` e [y](z.md)\n  - [ ] filho\n 1. um\n > fala ~~velha~~\n | a | **b** |\n |---|---|\n ***\n =====\n ![tela](t.png)')).toEqual([
      'heading Regras', '• <strong RF-01> usa <code x> e <link y>', ' • ☐ filho', '1. um', 'cita fala <del velha>',
      'row a | <strong b>', 'rule ', 'rule ', 'rule ', '<image tela>',
    ]);
  });

  it('a palavra mudada é marcada dentro do negrito, do link e da célula', () => {
    expect(shown('-O prazo é de **24 horas** no [site novo](s.md).\n+O prazo é de **48 horas** no [site velho](s.md).')).toEqual([
      'O prazo é de <strong {24} horas> no <link site {novo}>.', 'O prazo é de <strong {48} horas> no <link site {velho}>.',
    ]);
    expect(shown('-| multa | em reais |\n+| multa | em dólar |')).toEqual(['row multa | em {reais}', 'row multa | em {dólar}']);
    expect(shown('-- [ ] Conferir o aviso\n+- [x] Conferir o aviso')).toEqual(['• ☐ Conferir o aviso', '• {☑} Conferir o aviso']);
    expect(shown('-Só o texto\n+Só o texto **com ênfase**')).toEqual(['Só o texto', 'Só o texto <strong {com ênfase}>']);
  });

  it.each([
    ['a ênfase', 'O prazo é **fixo** hoje', 'O prazo é fixo hoje'],
    ['o tipo de ênfase', 'O prazo é **fixo** hoje', 'O prazo é *fixo* hoje'],
    ['o destino do link', 'Veja o [contrato](https://x.io/v1)', 'Veja o [contrato](https://x.io/v2)'],
    ['o título do link', 'Veja o [contrato](a.md "um")', 'Veja o [contrato](a.md "dois")'],
    ['o destino da imagem', 'Veja ![a tela](a.png)', 'Veja ![a tela](b.png)'],
    ['link que vira imagem', 'Veja [a tela](a.png)', 'Veja ![a tela](a.png)'],
    ['o nível do título', '# Visão geral', '## Visão geral'],
    ['o nível da citação', '> uma fala', '>> uma fala'],
    ['o código', 'Use `prazo` aqui', 'Use prazo aqui'],
    ['o riscado', 'Use ~~prazo~~ aqui', 'Use prazo aqui'],
    ['a barra do escape', 'Use a\\*b aqui', 'Use a*b aqui'],
    ['a régua', '---', '***'],
    ['o sublinhado do título', '===', '---'],
    ['o alinhamento da tabela', '|---|---|', '|:--|---|'],
    ['o marcador da lista', '* o boleto', '- o boleto'],
    ['título que vira negrito', '## Visão', '**Visão**'],
    ['texto e destino juntos', 'Veja o [contrato antigo](a.md) hoje', 'Veja o [contrato novo](b.md) hoje'],
  ])('trocar só %s continua à vista', (_, before, after) => {
    const lines = formatDiff([diff(`-${before}\n+${after}`)])[0]!.lines;
    // As duas linhas não podem se ler iguais, e a mudança tem marca ou é a linha inteira com a sintaxe.
    expect(read(lines[0]!)).not.toBe(read(lines[1]!));
    expect(lines.map((l) => l.cells.flat().flatMap((p) => p.segments).map((s) => s.text).join('')).join('')).toMatch(/[*#>`~\\:!]|\]\(|v1|v2|---/);
  });

  it('sem comparação por palavra, a diferença que não se lê também volta à sintaxe', () => {
    const long = 'palavra '.repeat(400);
    const [before, after] = formatDiff([diff(`-${long}[a](x.md)\n+${long}[a](y.md)`)])[0]!.lines.map(read);
    expect([before!.endsWith('[a](x.md)'), after!.endsWith('[a](y.md)')]).toEqual([true, true]);
  });

  it('código e arquivo de dados ficam como foram escritos', () => {
    expect(shown(' ```sh\n # instala **já**\n+| x |\n ```\n # Fim')).toEqual(['code ```sh', 'code # instala **já**', 'code | x |', 'code ```', 'heading Fim']);
    // O salto pode ter pulado o fecho.
    expect(shown(' ```sh\n a\n⋯\n # Fim')).toEqual(['code ```sh', 'code a', '', 'heading Fim']);
    expect(shown('+# comentário\n+texto: **x**', 'decisoes.yaml')).toEqual(['# comentário', 'texto: **x**']);
  });

  it('a mudança nunca some, em linhas tortas de todo tipo', () => {
    const bits = ['a1', 'b2', 'c3 ', ' ', '**', '*', '_', '`', '~~', '==', '[x](u1)', '[x](u2)', '![x](u1)', '[x](https://a.b)', '[x](http://a.b "t")', '|', '\\', '&lt;', '# ', '> ', '- ', '[x] ', '[ ] '];
    let seed = 11;
    const some = (n: number) => Array.from({ length: n }, () => bits[(seed = (seed * 48271) % 2147483647) % bits.length]!).join('');
    const lines = (a: string, b: string) => formatDiff([diff(`-${a}\n+${b}`)])[0]!.lines;
    // O destino fica só no `title`: não conta como algo à vista.
    const seen = ({ shape, quote, cells }: ShownLine) => JSON.stringify([shape, quote, cells.map((cell) => cell.map(({ kind, strong, del, segments }) => [kind, !!strong, !!del, segments]))]);
    for (let i = 0; i < 3_000; i++) {
      const [a, b] = [some(7), some(7)];
      const [before, after] = lines(a, b);
      if (a.trim() !== b.trim()) expect(seen(before!), `${a} → ${b}`).not.toBe(seen(after!));

      // A mesma frase com um só pedaço trocado: ou há uma marca, ou as duas linhas saem como foram escritas.
      const [start, end] = [`palavra um dois ${some(3)}`, `${some(3)} fim da frase aqui`];
      const [c, d] = [start + some(1) + end, start + some(1) + end];
      const pair = lines(c, d);
      const marked = pair.some((l) => l.cells.flat().some((p) => p.segments.some((s) => s.changed)));
      const raw = pair.every((l, k) => l.cells.flat().map((p) => p.text).join('') === [c, d][k]);
      if (c !== d) expect(marked || raw, `${c} → ${d}`).toBe(true);
    }
  });
});
