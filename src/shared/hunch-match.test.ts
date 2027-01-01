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

/** Uma palavra muda o assunto: nada de ligar, com ou sem outras decisões em volta. */
it.each([
  ['Quando usar a fila de pedidos?', 'Quando não usar a fila de pedidos?'],
  ['Quais pedidos passam pela aprovação?', 'Quais pedidos não passam pela aprovação?'],
  ['Como o pedido deixa de ser cobrado?', 'Como o pedido é cobrado?'],
  ['Quem acessa a conta A?', 'Quem acessa a conta B?'],
  ['Quem aprova descontos acima de 7%?', 'Quem aprova descontos acima de 15%?'],
  ['Quem nunca acessa os relatórios?', 'Quem acessa os relatórios?'],
  ['Quem aprova pedidos com desconto?', 'Quem aprova pedidos sem desconto?'],
  ['Onde ficam as fotos no S3?', 'Onde ficam as fotos na IA?'],
  ['Quem acessa a API?', 'Quem acessa o SQL?'],
  ['Como o contrato é assinado?', 'Como o contrário é assinado?'],
  ['Como registrar a contagem do estoque?', 'Como registrar a conta do estoque?'],
  ['Como a transferência é registrada?', 'Como a transportadora é registrada?'],
  ['Como o produto é cadastrado?', 'Como a produção é cadastrada?'],
  ['Quem aprova a entrada do material?', 'Quem aprova a saída do material?'],
  ['Onde ficam os pedidos antes da aprovação?', 'Onde ficam os pedidos depois da aprovação?'],
  ['Como o cliente paga o pedido?', 'Como o cliente cancela o pedido?'],
  ['Como a loja envia o pedido ao fornecedor?', 'Como a loja recebe o pedido do fornecedor?'],
  ['Onde ficam as respostas do cliente?', 'Por onde voltam as respostas do cliente?'],
  ['Onde ficam as notas?', 'Onde a entrada de notas é construída e em que ambiente ela roda?'],
])('%s não é %s', (asked, decided) => {
  const near = decision('D-04', decided, 'Escolha', 'Opção um', 'Opção dois');
  const team = decision('D-05', 'Como a equipe entra?', 'Login próprio', 'Senha', 'Conta Google');
  for (const list of [[near], [hosting, team, near]]) {
    expect(match([hunch(asked, 'Opção um', 'Opção dois')], list)).toEqual([]);
    expect(match([hunch(decided, 'Opção um', 'Opção dois')], list)).toEqual([['D-04', 'Opção um']]);
  }
});

/** Casos das arquiteturas dos evals: a palavra que só está numa opção não faz o assunto ser o mesmo. */
it.each([
  ['Como o paciente recebe mensagens do WhatsApp?', 'Como o paciente prova quem é ao abrir o agendamento?', 'Link pessoal nas mensagens do WhatsApp', 'Código que o paciente recebe'],
  ['Que tipo de app o supervisor usa?', 'Que tipo de aplicativo o vendedor usa para trabalhar sem sinal?', 'Android nativo', 'Página web'],
  ['De onde sai o total de sessões do fisioterapeuta?', 'De onde saem o saldo da guia e o total de faltas do paciente?', 'Contagem das sessões', 'Total que o fisioterapeuta guarda'],
  ['Que tipo de aparelho o vendedor usa?', 'Que tipo de aplicativo o vendedor usa no celular?', 'Android nativo no aparelho', 'Página web'],
])('%s não é %s', (asked, decided, chosen, other) => {
  const near = decision('D-04', decided, 'Escolha', chosen, other);
  for (const list of [[near], [...decisions, near]]) expect(match([hunch(asked, chosen, other)], list)).toEqual([]);
});

it.each([
  ['Como hospedar o sistema?', 'D-03'],
  ['Em que lugar fica a hospedagem?', 'D-03'],
  ['Quando os e-mails de confirmação são enviados?', 'D-01'],
  ['Que tipo de app o vendedor usa?', 'D-04'],
])('outra forma da mesma palavra ainda liga: %s', (asked, id) => {
  const app = decision('D-04', 'Que tipo de aplicativo os vendedores usam?', 'Android nativo', 'Android nativo', 'Página web');
  const options = [...decisions, app].find((d) => d.id === id)!.framing!.options.map((o) => o.option);
  expect(match([hunch(asked, options[0]!, options[1]!)], [...decisions, app])).toEqual([[id, options[0]]]);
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
