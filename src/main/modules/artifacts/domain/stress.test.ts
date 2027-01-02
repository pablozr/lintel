import { describe, expect, it } from 'vitest';
import type { RequirementItem, Requirements } from './requirements';
import { chooseLenses, readStress, stressRequest } from './stress';

const item = (id: string, text = 'O sistema deve abrir.'): RequirementItem => ({ id, text, criteria: [], origin: null, inferred: false });
const requirements = (rules: string[] = []): Requirements => ({
  project: 'Oficina',
  functional: [item('RF-01')],
  nonFunctional: [item('RNF-01')],
  rules: rules.map((text, i) => item(`RN-0${i + 1}`, text)),
  glossary: [],
  questions: [{ id: 'PA-01', question: 'Quando?', about: [], origin: null }],
  removed: [{ id: 'RF-09', reason: 'Saiu.', origin: null }],
});

describe('chooseLenses', () => {
  it.each([
    ['O sistema deve guardar o CPF do aluno.', 'privacidade'],
    ['O sistema deve gravar a venda pela API da transportadora.', 'falha'],
    ['O sistema deve registrar o preço e o reembolso.', 'dinheiro'],
    ['Peça abaixo de R$ 20 não gera ordem.', 'dinheiro'],
  ])('%s → %s, com o pre-mortem', (text, lens) => {
    expect(chooseLenses(requirements([text]))).toEqual([lens, 'pre-mortem']);
  });

  it('sem nada que chame outra lente, fica só o pre-mortem', () => {
    expect(chooseLenses(requirements(['O aviso importante aparece no topo.']))).toEqual(['pre-mortem']);
  });

  it('com as três, ficam as duas com mais itens, e o empate segue a ordem fixa', () => {
    const [cpf, api, price] = ['O CPF é obrigatório.', 'A API responde.', 'O preço é fixo.'];
    expect(chooseLenses(requirements([cpf!, api!, price!, price!]))).toEqual(['dinheiro', 'privacidade', 'pre-mortem']);
    expect(chooseLenses(requirements([price!, api!, cpf!]))).toEqual(['privacidade', 'falha', 'pre-mortem']);
  });

  it('o que o projeto deixou de fora não chama lente', () => {
    expect(chooseLenses(requirements(['O pagamento é feito no balcão, fora do sistema.', 'O sistema não se integra ao ERP.']))).toEqual(['pre-mortem']);
  });

  it.each(['O relatório deve trazer o texto integral da ata.', 'Os integrantes da equipe veem o quadro.'])('%s não é integração', (text) => {
    expect(chooseLenses(requirements([text]))).toEqual(['pre-mortem']);
  });

  it.each(['O sistema deve se integrar ao estoque.', 'A integração com o estoque roda à noite.', 'O sistema integrado ao estoque mostra o saldo.'])('%s é integração', (text) => {
    expect(chooseLenses(requirements([text]))).toEqual(['falha', 'pre-mortem']);
  });

  it.each([
    ['O sistema deve gravar o pedido no outro sistema pela API.', 'falha'],
    ['O sistema deve mostrar o pagamento registrado em outro sistema.', 'dinheiro'],
    ['O sistema também deve mostrar o pagamento registrado em outro sistema.', 'dinheiro'],
    ['O app deve mostrar o pagamento registrado em outro sistema.', 'dinheiro'],
    ['O sistema precisa mostrar o pagamento registrado em outro sistema.', 'dinheiro'],
    ['Os sistemas devem mostrar o pagamento registrado em outro sistema.', 'dinheiro'],
  ])('%s é trabalho do projeto, não exclusão', (text, lens) => {
    expect(chooseLenses(requirements([text]))).toEqual([lens, 'pre-mortem']);
  });

  it.each(['O prontuário do paciente fica no outro sistema que a clínica já usa.', 'O pagamento é feito em outro sistema.', 'O pagamento pelo WhatsApp deve ficar em outro sistema.', 'O sistema não deve cobrar: o pagamento é feito em outro sistema.'])(
    '%s continua de fora',
    (text) => {
      expect(chooseLenses(requirements([text]))).toEqual(['pre-mortem']);
    },
  );

  it('o pedido cita só as lentes escolhidas', () => {
    const request = stressRequest(['falha', 'pre-mortem']);
    expect(request).toContain('- falha:');
    expect(request).toContain('- pre-mortem:');
    expect(request).not.toContain('privacidade');
  });
});

describe('readStress', () => {
  const card = (alvo: string, cenario = 'A luz acaba no meio do registro.') =>
    `  - cenario: ${cenario}\n    alvo: ${alvo}\n    muda: [{ se: puder perder, entao: recomeça }, { se: não puder, entao: guarda o rascunho }]\n    sugestao: Guardar o rascunho.\n`;
  const read = (...cards: string[]) => readStress(`cartoes:\n${cards.join('')}`, requirements(['Regra.']));

  it('lê os cartões, com alvo em requisito ou no projeto', () => {
    const { cards, problems } = read(card('RF-01'), card('RN-01'), card('projeto'));
    expect(problems).toEqual([]);
    expect(cards?.map((c) => c.target)).toEqual(['RF-01', 'RN-01', 'projeto']);
    expect(cards?.[0]).toEqual({ scenario: 'A luz acaba no meio do registro.', target: 'RF-01', paths: [{ condition: 'puder perder', outcome: 'recomeça' }, { condition: 'não puder', outcome: 'guarda o rascunho' }], suggestion: 'Guardar o rascunho.' });
  });

  it('nenhum cartão é uma resposta válida, e as lentes dizem o que foi olhado', () => {
    expect(readStress('lentes: [pre-mortem, falha, outra]\ncartoes: []', requirements())).toEqual({ cards: [], lenses: ['falha', 'pre-mortem'], written: 0, unknown: [], problems: [] });
    expect(readStress('cartoes: []', requirements()).lenses).toEqual([]);
  });

  it.each(['RF-42', 'RF-09', 'PA-01', 'rf-01'])('recusa o alvo %s: inexistente, retirado, pergunta ou fora do padrão', (id) => {
    const { cards, unknown, written, problems } = read(card(id), card('RF-01'));
    expect(unknown).toEqual([id]);
    expect(written).toBe(2);
    expect(cards?.map((c) => c.target)).toEqual(['RF-01']);
    expect(problems).toEqual([expect.stringContaining(id)]);
  });

  it('fica com os cinco primeiros e aponta o excesso', () => {
    const { cards, problems } = read(...Array.from({ length: 6 }, () => card('RF-01')));
    expect(cards).toHaveLength(5);
    expect(problems).toEqual([expect.stringContaining('6 cartões')]);
  });

  it('arquivo quebrado ou com campo faltando não vira cartão', () => {
    expect(readStress('cartoes: [', requirements()).cards).toBeNull();
    const missing = readStress('cartoes:\n  - { cenario: Algo., alvo: RF-01, muda: [{ se: a, entao: b }, { se: c, entao: d }] }\n', requirements());
    expect(missing.cards).toBeNull();
    expect(missing.problems).toEqual([expect.stringContaining('falta sugestao')]);
  });

  it.each([
    ['em texto corrido, do formato antigo', 'Guardar ou recomeçar.', 'formato antigo'],
    ['com um caminho', '[{ se: a, entao: b }]', 'de 2 a 3'],
    ['com quatro caminhos', `[${Array(4).fill('{ se: a, entao: b }').join(', ')}]`, 'de 2 a 3'],
    ['sem o entao', '[{ se: a }, { se: c, entao: d }]', 'entao'],
  ])('recusa o muda %s, e diz o motivo', (_, muda, problem) => {
    const reading = readStress(`cartoes:\n  - { cenario: Algo., alvo: RF-01, muda: ${muda}, sugestao: Algo. }\n`, requirements());
    expect(reading.cards).toBeNull();
    expect(reading.problems.join()).toContain(problem);
  });

  it('nem analisa um arquivo enorme', () => {
    expect(readStress(`cartoes: []\n#${'x'.repeat(64_000)}`, requirements())).toMatchObject({ cards: null, problems: [expect.stringContaining('grande demais')] });
  });
});
