import { describe, expect, it } from 'vitest';
import type { DiffLine } from '../../../shared/contracts';
import { markDiff, pairWords, type Segment } from './word-diff';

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
  });

  it('pareia cada linha com a mais parecida, na ordem', () => {
    const { added } = pairWords(['O prazo é de 24 horas.'], ['Frase nova sem relação alguma.', 'O prazo é de 48 horas.']);
    expect(added[0]).toBeNull();
    expect(changed(added[1])).toEqual(['48']);
  });

  it('texto com HTML é só texto', () => {
    const { added } = pair('Mostrar o nome do cliente.', 'Mostrar o <img src=x onerror=alert(1)> nome do cliente.');
    expect(joined(added)).toBe('Mostrar o <img src=x onerror=alert(1)> nome do cliente.');
  });

  it('texto enorme cai no diff por linha, sem travar', () => {
    const long = 'palavra '.repeat(5_000);
    expect(pair(long, long + 'nova')).toEqual({ removed: null, added: null });
    const many = Array.from({ length: 3_000 }, (_, i) => `O sistema deve guardar o item ${i} do cadastro de clientes.`);
    const start = performance.now();
    const { added } = pairWords(many, many.map((line) => line.replace('guardar', 'apagar')));
    expect(performance.now() - start).toBeLessThan(1_500);
    expect(changed(added[0])).toEqual(['apagar']);
    expect(added.at(-1)).toBeNull();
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
});
