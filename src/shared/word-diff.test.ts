import { describe, expect, it } from 'vitest';
import type { DiffLine } from './contracts';
import { markDiff, newBudget, pairWords, type Segment } from './word-diff';

const changed = (segments: Segment[] | null | undefined) => segments?.filter((s) => s.changed).map((s) => s.text) ?? [];
const joined = (segments: Segment[] | null | undefined) => segments?.map((s) => s.text).join('');
const pair = (before: string, after: string) => {
  const { removed, added } = pairWords([before], [after]);
  return { removed: removed[0], added: added[0] };
};

describe('pairWords', () => {
  it('marca só a palavra trocada, e o número inteiro', () => {
    const { removed, added } = pair('Pedido acima de R$ 1.000 precisa do gerente.', 'Pedido acima de R$ 5.000 precisa do gerente.');
    expect(changed(removed)).toEqual(['1.000']);
    expect(changed(added)).toEqual(['5.000']);
    expect(joined(added)).toBe('Pedido acima de R$ 5.000 precisa do gerente.');
  });

  it('acento faz parte da palavra, composto ou decomposto', () => {
    const { removed, added } = pair('A emissão não é automática.', 'A emissão já é automática.');
    expect(changed(removed)).toEqual(['não']);
    expect(changed(added)).toEqual(['já']);
    expect(changed(pair('Sem emissao no portal hoje.', 'Sem emissão no portal hoje.').added)).toEqual(['emissão']);
    expect(pair('A emissão é manual.', 'A emissão é manual.'.normalize('NFD'))).toEqual({ removed: null, added: null });
  });

  it('inserção no meio: um trecho só, e a pontuação e o espaço não geram ruído', () => {
    const { removed, added } = pair('O sistema deve emitir o boleto.', 'O sistema  deve emitir o boleto e o pix.');
    expect(removed).toBeNull();
    expect(changed(added)).toEqual(['e o pix']);
    expect(changed(pair('Enviar o aviso ao cliente', 'Enviar o aviso ao cliente.').added)).toEqual(['.']);
  });

  it('linha sem par e linha idêntica ficam como antes', () => {
    // Só o começo de praxe do EARS em comum (6 de 17 palavras): não é a mesma frase.
    expect(pair('O sistema deve enviar a lista à contabilidade.', 'O sistema deve bloquear o usuário após três tentativas.')).toEqual({
      removed: null,
      added: null,
    });
    expect(pair('### RF-01', '### RF-02')).toEqual({ removed: null, added: null });
    expect(pair('Nada mudou aqui.', 'Nada mudou aqui.')).toEqual({ removed: null, added: null });
  });

  it('metade das palavras em comum já é a mesma frase', () => {
    expect(changed(pair('enviar um e-mail hoje', 'enviar uma mensagem hoje').added)).toEqual(['uma mensagem']);
    // 2 em comum de 4 e 5 palavras: pouco menos que a metade.
    expect(pair('enviar um aviso hoje', 'apagar um pedido antigo hoje').added).toBeNull();
  });

  it('pareia cada linha com a mais parecida, na ordem', () => {
    const { added } = pairWords(['O prazo é de 24 horas.'], ['Frase nova sem relação alguma.', 'O prazo é de 48 horas.']);
    expect(added[0]).toBeNull();
    expect(changed(added[1])).toEqual(['48']);
  });

  it('item removido não faz os que ficaram parecerem mudados, nem com a ordem trocada', () => {
    const criterion = (state: string, shown: string) => `Dado um boleto ${state}, quando o cliente abre o portal, então o sistema mostra o ${shown}.`;
    const [a, b, c] = [criterion('vencido', 'valor com juros'), criterion('pago', 'recibo'), criterion('cancelado', 'motivo')];
    expect(pairWords([a, b, c], [b, c])).toEqual({ removed: [null, null, null], added: [null, null] });
    expect(pairWords([a, b], [b, a])).toEqual({ removed: [null, null], added: [null, null] });
    const { removed, added } = pairWords([a, b, c], [b, criterion('cancelado', 'motivo do cancelamento')]);
    expect(removed).toEqual([null, null, null]);
    expect([added[0], changed(added[1])]).toEqual([null, ['do cancelamento']]);
  });

  it('entre várias parecidas, fica o conjunto de pares mais parecido, sem cruzar', () => {
    const email = 'O sistema deve enviar o boleto por e-mail ao cliente.';
    const sms = 'O sistema deve enviar o boleto por SMS ao gerente.';
    const regional = 'O sistema deve enviar o boleto por SMS ao gerente regional.';
    const two = pairWords([email, sms], [regional]);
    expect(two.removed).toEqual([null, null]);
    expect(changed(two.added[0])).toEqual(['regional']);
    // A primeira candidata também passa do limiar, mas a segunda é mais parecida.
    const other = pairWords([sms], [email.replace('cliente', 'fornecedor'), regional]);
    expect([other.added[0], changed(other.added[1])]).toEqual([null, ['regional']]);
    // Trocadas de lugar: só um dos pares cabe na ordem.
    const crossed = pairWords(['O prazo do boleto é de 24 horas.', 'A multa do atraso é de 2 reais.'], ['A multa do atraso é de 3 reais.', 'O prazo do boleto é de 48 horas.']);
    expect(crossed.added.filter(Boolean)).toHaveLength(1);
  });

  it('com linhas que não mudaram em volta, cada marca cai na linha certa dos dois lados', () => {
    const [a, b] = ['O prazo do boleto é de 24 horas.', 'A multa do atraso é de 2 reais.'];
    const edited = 'A multa do atraso é de 3 reais.';
    const second = pairWords([a, b], [a, edited]);
    expect([second.removed[0], second.added[0]]).toEqual([null, null]);
    expect([joined(second.removed[1]), changed(second.removed[1])]).toEqual([b, ['2']]);
    expect([joined(second.added[1]), changed(second.added[1])]).toEqual([edited, ['3']]);
    // De duas cópias, só uma ficou: a outra é a que mudou.
    const copies = pairWords([b, b], [b, edited]);
    expect([copies.added[0], changed(copies.added[1])]).toEqual([null, ['3']]);
    expect(copies.removed.filter(Boolean)).toHaveLength(1);
  });

  it('acento composto de um lado e decomposto do outro: só a palavra trocada, e cada lado como foi escrito', () => {
    const before = 'A emissão do cartão é automática após 24 horas.';
    const after = before.replace('24', '48').normalize('NFD');
    for (const [x, y] of [[before, after], [after, before]] as const) {
      const { removed, added } = pair(x, y);
      expect([joined(removed), joined(added)]).toEqual([x, y]);
      expect([changed(removed), changed(added)].map((c) => c.length)).toEqual([1, 1]);
    }
  });

  it('a linha que ficou não faz par com a parecida que entrou', () => {
    const b = 'A multa do atraso é de 2 reais.';
    expect(pairWords([b], [b, 'A multa do atraso é de 3 reais.'])).toEqual({ removed: [null], added: [null, null] });
  });

  it('acento decomposto depois da última palavra mudada fica no pedaço que não mudou', () => {
    const before = 'O prazo é de 24 horas após a emissão.'.normalize('NFD');
    const after = before.replace('24', '48');
    const { removed, added } = pair(before, after);
    const tail = ' horas após a emissão.'.normalize('NFD');
    expect(removed?.slice(-2)).toEqual([{ text: '24', changed: true }, { text: tail, changed: false }]);
    expect(added?.slice(-2)).toEqual([{ text: '48', changed: true }, { text: tail, changed: false }]);
  });

  it.each([
    ['acento decomposto', (text: string) => text.normalize('NFD')],
    ['espaço dobrado', (text: string) => text.replaceAll(' ', '  ')],
    ['recuo de lista', (text: string) => `  ${text}`],
  ])('a linha que só mudou na escrita (%s) não disputa par com a que mudou', (_name, rewrite) => {
    const [a, b] = ['A emissão é automática.', 'O prazo é de 24 horas.'];
    const { removed, added } = pairWords([a, b], ['O prazo é de 48 horas.', rewrite(a)]);
    expect([removed[0], changed(removed[1])]).toEqual([null, ['24']]);
    expect([changed(added[0]), added[1]]).toEqual([['48'], null]);
  });

  it('a mais parecida ganha mesmo vindo antes, e um par quase igual vale mais que dois só parecidos', () => {
    const early = pairWords(['O aviso vai por e-mail ao cliente hoje.'], ['O aviso vai por SMS ao cliente hoje.', 'O aviso vai por SMS ao gerente amanhã.']);
    expect([changed(early.added[0]), early.added[1]]).toEqual([['SMS'], null]);

    const criterion = (state: string, shown: string) => `Dado um boleto ${state}, quando o cliente abre o portal, então o sistema mostra o ${shown}.`;
    const { removed, added } = pairWords(
      [criterion('vencido', 'valor com juros'), criterion('pago', 'recibo em até 24 horas')],
      [criterion('pago', 'recibo em até 48 horas'), criterion('cancelado', 'motivo')],
    );
    expect([removed[0], changed(removed[1])]).toEqual([null, ['24']]);
    expect([changed(added[0]), added[1]]).toEqual([['48'], null]);
  });

  it('os pedaços juntos são o texto original, com espaço duplo, tab, acento decomposto e emoji', () => {
    const before = ' O  aviso\tnão vai 👍🏽 ao cliente hoje  '.normalize('NFD');
    const after = ' O  aviso\tjá vai 👍🏿 ao  cliente amanhã  '.normalize('NFD');
    const { removed, added } = pair(before, after);
    expect(joined(removed)).toBe(before);
    expect(joined(added)).toBe(after);
  });

  it('emoji composto é marcado inteiro', () => {
    expect(changed(pair('Mostrar 👍🏽 no aviso final.', 'Mostrar 👍🏿 no aviso final.').added)).toEqual(['👍🏿']);
    expect(changed(pair('Mostrar 👨‍👩‍👧 no aviso final.', 'Mostrar 👨‍👩‍👦 no aviso final.').added)).toEqual(['👨‍👩‍👦']);
    expect(changed(pair('Mostrar 🇧🇷 no aviso final.', 'Mostrar 🇧🇪 no aviso final.').added)).toEqual(['🇧🇪']);
    expect(changed(pair('Mostrar 1️⃣ no aviso final.', 'Mostrar 2️⃣ no aviso final.').added)).toEqual(['2️⃣']);
    const [england, scotland] = ['gbeng', 'gbsct'].map((code) => `🏴${[...code].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join('')}\u{E007F}`);
    expect(changed(pair(`Mostrar ${england} no aviso final.`, `Mostrar ${scotland} no aviso final.`).added)).toEqual([scotland]);
  });

  it('texto com HTML é só texto', () => {
    const { added } = pair('Mostrar o nome do cliente.', 'Mostrar o <img src=x onerror=alert(1)> nome do cliente.');
    expect(joined(added)).toBe('Mostrar o <img src=x onerror=alert(1)> nome do cliente.');
  });

  it('texto enorme cai no diff por linha, sem travar', () => {
    const long = 'palavra '.repeat(5_000);
    expect(pair(long, long + 'nova')).toEqual({ removed: null, added: null });
    // Perto do limite de 2.000 letras ainda compara.
    const near = 'palavra '.repeat(248);
    expect(changed(pair(near + 'velha', near + 'nova').added)).toEqual(['nova']);
    const many = Array.from({ length: 3_000 }, (_, i) => `O sistema deve guardar o item ${i} do cadastro de clientes.`);
    const start = performance.now();
    const { added } = pairWords(many, many.map((line) => line.replace('guardar', 'apagar')));
    expect(performance.now() - start).toBeLessThan(1_500);
    const huge = (verb: string) => Array.from({ length: 300_000 }, (_, i) => `${verb} o item ${i}`);
    const [before, after] = [huge('guardar'), huge('apagar')];
    const again = performance.now();
    pairWords(before, after);
    expect(performance.now() - again).toBeLessThan(500);
    expect(added.every((line) => line === null)).toBe(true);
  });

  it('o limite é um só para a tela: o trecho que não cabe no que sobrou fica por linha', () => {
    const before = ['O prazo é de 24 horas.'];
    const after = ['O prazo é de 48 horas.'];
    const budget = newBudget();
    const full = budget.left;
    expect(pairWords(before, after, budget).added[0]).not.toBeNull();
    // Um par: o custo fixo e 7 × 7 sinais.
    expect(full - budget.left).toBe(149);
    expect(pairWords(before, after, { left: 149 }).added[0]).not.toBeNull();
    expect(pairWords(before, after, { left: 148 }).added[0]).toBeNull();
  });
});

describe('markDiff', () => {
  const line = (kind: DiffLine['kind'], text: string): DiffLine => ({ kind, text });

  it('pareia o que saiu com o que entrou dentro do mesmo trecho', () => {
    const lines = [
      line('saiu', 'O prazo é de 24 horas.'),
      line('entrou', 'O prazo é de 48 horas.'),
      line('igual', 'contexto'),
      line('saiu', 'O aviso vai por e-mail hoje.'),
      line('salto', ''),
      line('entrou', 'O aviso vai por SMS hoje.'),
    ];
    const marks = markDiff([{ path: 'a.md', change: 'mudou', lines }]);
    expect(changed(marks.get(lines[0]!))).toEqual(['24']);
    expect(changed(marks.get(lines[1]!))).toEqual(['48']);
    expect(marks.size).toBe(2);
  });

  it('os arquivos dividem o mesmo limite: quando acaba, o resto fica por linha', () => {
    const file = (path: string) => ({
      path,
      change: 'mudou' as const,
      lines: ['guardar', 'apagar'].flatMap((verb, side) =>
        Array.from({ length: 75 }, (_, i) => line(side ? 'entrou' : 'saiu', `O sistema deve ${verb} o item${i} hoje.`)),
      ),
    });
    const files = [file('a.md'), file('b.md'), file('c.md')];
    const marks = markDiff(files);
    expect(files.map(({ lines }) => lines.filter((l) => marks.has(l)).length)).toEqual([150, 150, 0]);
  });
});
