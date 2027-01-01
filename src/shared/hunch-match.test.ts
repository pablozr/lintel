import { expect, it } from 'vitest';
import type { AnsweredHunch, ArchitectureDecision } from './contracts';
import { matchHunches } from './hunch-match';

const decision = (id: string, question: string, title: string, ...options: string[]) =>
  ({
    id,
    title,
    framing: { question, options: options.map((option) => ({ option, wins: '', loses: '' })) },
    alternatives: options.slice(1).map((option) => ({ option, rejected: '' })),
  }) as unknown as ArchitectureDecision;
const hunch = (question: string, answer: string, other: string): AnsweredHunch => ({ question, options: [answer, other], answer });
const match = (hunches: AnsweredHunch[], decisions: ArchitectureDecision[]) => [...matchHunches(hunches, decisions)].map(([id, h]) => [id, h.answer]);

const email = decision('D-01', 'Em que momento o e-mail de confirmação é enviado?', 'E-mails saem por uma fila', 'Gravar numa fila e enviar depois', 'Enviar dentro da requisição');
const orders = decision('D-02', 'Os pedidos e as aprovações ficam juntos ou separados?', 'Um banco só para pedidos e aprovações', 'Um banco para tudo', 'Um banco por assunto');
const hosting = decision('D-03', 'Onde o sistema fica hospedado?', 'Hospedagem na nuvem', 'Nuvem gerenciada', 'Máquina da empresa');
const decisions = [email, orders, hosting];
const aboutEmail = hunch('Quando o e-mail de confirmação deve ser enviado?', 'Enviar na hora', 'Gravar numa fila');
const aboutOrders = hunch('Pedidos e aprovações ficam no mesmo banco?', 'Bancos separados', 'Um banco para tudo');

it('liga o palpite à decisão que fala do mesmo assunto', () => {
  expect(match([aboutEmail, aboutOrders], decisions)).toEqual([['D-01', 'Enviar na hora'], ['D-02', 'Bancos separados']]);
});

it('a decisão que saiu da arquitetura, ou que mudou de pergunta, fica sem palpite', () => {
  expect(match([aboutEmail], [orders, hosting])).toEqual([]);
  const changed = decision('D-01', 'Quem avisa o cliente quando a entrega atrasa?', 'Aviso pelo painel', 'Painel do atendente', 'Mensagem automática');
  expect(match([aboutEmail], [changed, orders, hosting])).toEqual([]);
});

it('duas decisões que servem à mesma pergunta: não escolhe uma', () => {
  expect(match([aboutEmail], [...decisions, { ...email, id: 'D-09' }])).toEqual([]);
});

it('ID repetido no arquivo: a linha não aparece nas duas decisões', () => {
  expect(match([aboutEmail], [email, orders, { ...hosting, id: 'D-01' }])).toEqual([]);
});

it('as mesmas palavras com os papéis trocados são outra pergunta', () => {
  const warns = decision('D-04', 'Como o estoque avisa a loja?', 'Aviso por mensagem', 'Mensagem', 'Chamada direta');
  expect(match([hunch('Como a loja avisa o estoque?', 'Mensagem', 'Chamada direta')], [...decisions, warns])).toEqual([]);
  expect(match([hunch('De que forma o estoque avisa a loja?', 'Mensagem', 'Chamada direta')], [...decisions, warns])).toEqual([['D-04', 'Mensagem']]);
});

it('duas respostas diferentes para a mesma decisão: não escolhe uma', () => {
  const again = { ...aboutEmail, answer: 'Gravar numa fila' };
  expect(match([aboutEmail, again], decisions)).toEqual([]);
  expect(match([aboutEmail, again, aboutEmail], decisions)).toEqual([]);
  expect(match([aboutEmail, aboutEmail], decisions)).toEqual([['D-01', 'Enviar na hora']]);
});

it.each([
  ['só as opções coincidem', 'Onde ficam os pagamentos?', 'Onde ficam os pedidos?', ['Banco do ERP', 'Banco próprio']],
  ['só o destino coincide', 'Como o estoque chega ao ERP?', 'Como o pedido chega ao ERP?', ['Gravação direta', 'Fila intermediária']],
  ['é outro estado da mesma coisa', 'Onde ficam os pedidos aprovados?', 'Onde ficam os pedidos cancelados?', ['Banco do ERP', 'Banco próprio']],
])('decisão parecida, mas de outro assunto: %s', (_name, asked, decided, options) => {
  const near = decision('D-04', decided, options[0]!, ...options);
  for (const list of [[near], [...decisions, near]]) expect(match([hunch(asked, options[0]!, options[1]!)], list)).toEqual([]);
});

it('assunto sem decisão, ou só palavras comuns, fica de fora', () => {
  expect(match([hunch('Como as pessoas entram no aplicativo?', 'Com senha', 'Com a conta da empresa')], decisions)).toEqual([]);
  expect(match([hunch('Como o sistema usa os dados?', 'Nuvem gerenciada', 'Máquina da empresa')], decisions)).toEqual([]);
});

it('arquitetura antiga, sem a pergunta da decisão, não recebe palpite', () => {
  expect(match([aboutEmail], decisions.map((d) => ({ ...d, framing: null }) as unknown as ArchitectureDecision))).toEqual([]);
});

it('sem decisões ou sem palpites não há o que mostrar', () => {
  expect(match([aboutEmail], [])).toEqual([]);
  expect(match([], decisions)).toEqual([]);
});
