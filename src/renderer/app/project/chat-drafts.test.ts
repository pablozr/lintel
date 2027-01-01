/// <reference lib="dom" />
import '@angular/compiler';
import { effect, ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { afterEach, beforeEach, expect, it, vi, type Mock } from 'vitest';
import type { ChatMessage, ProviderStatus, RunEvent, SendMessageInput, StageId, ThreadView } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Appearance } from '../core/appearance';
import { ChatDrafts } from '../core/chat-drafts';
import { Models } from '../core/models';
import { Workspace } from '../core/workspace';
import { Recorder } from '../meetings/recorder';
import { StageChat } from './stage-chat';

// Sair para o Início destrói a conversa; voltar cria outra. Os efeitos, que leem o DOM, não rodam aqui.
vi.mock('@angular/core', async (original) => ({ ...await original<typeof import('@angular/core')>(), effect: vi.fn() }));

beforeEach(() => {
  const disk = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: vi.fn((k: string, v: string) => void disk.set(k, v)) });
});
afterEach(() => void vi.unstubAllGlobals());

const said = (id: string, text: string) => ({ id, role: 'voce', text, runId: 'r1', provider: 'claude' }) as ChatMessage;
const view = (messages: ChatMessage[] = [], activeRun: ThreadView['activeRun'] = null): ThreadView =>
  ({ projectId: 'A', stage: 'ata', provider: 'claude', messages, activeRun });
const running = { id: 'r1', state: 'rodando' } as ThreadView['activeRun'];

function setup() {
  const workflow = {
    thread: vi.fn(async () => view()),
    skills: async () => [{ name: 'ata' }, { name: 'pendencias' }],
    getSettings: async () => null,
    onEvent: (_listener: (event: RunEvent) => void) => () => {},
    providers: async (): Promise<Partial<ProviderStatus>[]> => [{ id: 'claude', consentAcceptedAt: '2026-12-25' }],
    send: vi.fn(async (input: SendMessageInput) => view([said('1', input.text)], running)),
  };
  /** O modelo e o raciocínio escolhidos agora. */
  const choice: { model?: string; effort?: string } = {};
  const providers = [
    { provide: LINTEL_API, useValue: { workflow } },
    { provide: Workspace, useValue: {} },
    { provide: Models, useValue: { choice: () => ({ ...choice }), option: () => undefined } },
    { provide: Appearance, useValue: { reducedMotion: () => true } },
    ...[Recorder, ElementRef].map((provide) => ({ provide, useValue: {} })),
  ];
  const app = Injector.create({ providers: [{ provide: ChatDrafts }] });
  const open = (project = 'A', at: StageId = 'ata') => {
    const screen = Injector.create({ providers, parent: app }) as Injector & { destroy(): void };
    const effects = vi.mocked(effect).mock.calls.length;
    const chat = runInInjectionContext(screen, () => new StageChat());
    // O 1º efeito é o da troca de projeto ou etapa, que o teste roda à mão.
    const switched = vi.mocked(effect).mock.calls[effects]![0] as unknown as () => void;
    const stage = signal(at);
    const projectId = signal(project);
    Object.assign(chat, {
      projectId,
      stage,
      scroller: signal({ nativeElement: {} }),
      rodape: signal({ nativeElement: { getBoundingClientRect: () => ({ top: 0 }) } }),
      entrada: signal({ nativeElement: { focus: () => {} } }),
    });
    chat['thread'].set(view());
    return { chat, stage, projectId, switched, leave: () => screen.destroy() };
  };
  return { workflow, open, choice };
}

it('ir ao Início e voltar traz o rascunho de cada etapa', () => {
  const { open } = setup();
  const first = open();
  first.chat['text'].set('pedido da ata');
  first.chat['kept'].set('guardado');
  first.stage.set('requisitos');
  first.chat['text'].set('pedido dos requisitos');
  first.leave();
  const back = open();
  expect(back.chat['text']()).toBe('pedido da ata');
  expect(back.chat['kept']()).toBe('guardado');
  back.stage.set('requisitos');
  expect(back.chat['text']()).toBe('pedido dos requisitos');
  expect(back.chat['kept']()).toBe('');
  expect(open('B').chat['text']()).toBe('');
});

it('o rascunho não vai para o disco', () => {
  const { chat } = setup().open();
  chat['text'].set('dado sensível');
  chat['kept'].set('outro');
  expect(localStorage.setItem).not.toHaveBeenCalled();
});

it('enviar limpa o rascunho', async () => {
  const { open } = setup();
  const first = open();
  first.chat['text'].set('Gere a ata');
  await first.chat['send']();
  first.leave();
  expect(open().chat['text']()).toBe('');
});

it('sair no meio do envio e voltar não manda o mesmo pedido de novo', async () => {
  const { open, workflow } = setup();
  let answer!: (thread: ThreadView) => void;
  workflow.send.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  const first = open();
  first.chat['text'].set('Gere a ata');
  const sent = first.chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  first.leave();
  const { chat } = open();
  expect(chat['sending']()).toBe(true);
  await chat['send']();
  expect(workflow.send).toHaveBeenCalledTimes(1);
  answer(view([said('1', 'Gere a ata')], running));
  await sent;
  expect(chat['text']()).toBe('');
  expect(chat['sending']()).toBe(false);
});

it('o que a pessoa escreveu depois de voltar não é apagado pelo envio antigo', async () => {
  const { open, workflow } = setup();
  let answer!: (thread: ThreadView) => void;
  workflow.send.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  const first = open();
  first.chat['text'].set('Gere a ata');
  const sent = first.chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  first.leave();
  const { chat } = open();
  chat['text'].set('Outra coisa');
  answer(view([said('1', 'Gere a ata')], running));
  await sent;
  expect(chat['text']()).toBe('Outra coisa');
});

it('envio sem resposta: depois de sair e voltar, a conversa relida reconhece o pedido', async () => {
  const { open, workflow } = setup();
  let fail!: (error: Error) => void;
  workflow.send.mockReturnValueOnce(new Promise((_resolve, reject) => (fail = reject)));
  const first = open();
  first.chat['text'].set('Gere a ata');
  const sent = first.chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  first.leave();
  fail(new Error('caiu'));
  await sent;
  const { chat } = open();
  expect(chat['text']()).toBe('Gere a ata');
  workflow.thread.mockResolvedValue(view([said('1', 'Gere a ata')]));
  await chat['reload']('A', 'ata');
  expect(chat['text']()).toBe('');
});

it('voltar antes de o envio antigo falhar: enviar de novo confere a conversa e não repete o pedido', async () => {
  const { open, workflow } = setup();
  let fail!: (error: Error) => void;
  workflow.send.mockReturnValueOnce(new Promise((_resolve, reject) => (fail = reject)));
  const first = open();
  // Com outra skill seria outro pedido: a lista precisa ter chegado nas duas telas.
  await vi.waitFor(() => expect(first.chat['stageSkills']()).toHaveLength(2));
  first.chat['text'].set('Gere a ata');
  const sent = first.chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  first.leave();
  workflow.thread.mockResolvedValue(view([said('1', 'Gere a ata')]));
  const { chat } = open();
  await chat['reload']('A', 'ata');
  await vi.waitFor(() => expect(chat['stageSkills']()).toHaveLength(2));
  fail(new Error('caiu'));
  await sent;
  await chat['send']();
  expect(workflow.send).toHaveBeenCalledTimes(1);
  expect(chat['text']()).toBe('');
});

it('sair antes de o pedido sair: nada é enviado, o texto fica e o envio não trava', async () => {
  const { open, workflow } = setup();
  const first = open();
  first.chat['text'].set('Gere a ata');
  const sent = first.chat['send']();
  first.leave();
  await sent;
  expect(workflow.send).not.toHaveBeenCalled();
  const { chat } = open();
  expect(chat['text']()).toBe('Gere a ata');
  expect(chat['sending']()).toBe(false);
});

it('dois projetos enviando, respostas fora de ordem: cada um limpa só o seu rascunho', async () => {
  const { open, workflow } = setup();
  const answers = new Map<string, (thread: ThreadView) => void>();
  workflow.send.mockImplementation((input) => new Promise((resolve) => answers.set(input.projectId, resolve)));
  const a = open('A');
  a.chat['text'].set('Pedido de A');
  const sentA = a.chat['send']();
  await vi.waitFor(() => expect(answers.has('A')).toBe(true));
  a.leave();
  const b = open('B');
  b.chat['thread'].set({ ...view(), projectId: 'B' });
  b.chat['text'].set('Pedido de B');
  const sentB = b.chat['send']();
  await vi.waitFor(() => expect(answers.has('B')).toBe(true));
  answers.get('B')!({ ...view([said('1', 'Pedido de B')], running), projectId: 'B' });
  await sentB;
  expect(b.chat['text']()).toBe('');
  b.leave();
  const back = open('A');
  expect(back.chat['text']()).toBe('Pedido de A');
  expect(back.chat['sending']()).toBe(true);
  answers.get('A')!(view([said('1', 'Pedido de A')], running));
  await sentA;
  expect(back.chat['text']()).toBe('');
});

/** O main guarda o que recebeu; o teste decide quando cada chamada anda e o que se perde no caminho. */
function recorder() {
  const env = setup();
  const saved: SendMessageInput[] = [];
  /** O que A/ata já tinha antes. */
  const history: ChatMessage[] = [];
  const conversation = (projectId: string, stage: StageId): ThreadView => ({
    ...view(saved.flatMap((s, i) => (s.projectId === projectId && s.stage === stage ? [said(`m${i}`, s.text)] : []))),
    projectId,
    stage,
  });
  const withHistory = (thread: ThreadView) =>
    thread.projectId === 'A' && thread.stage === 'ata' ? { ...thread, messages: [...history, ...thread.messages] } : thread;
  const read = async (projectId: string, stage: StageId) => withHistory(conversation(projectId, stage));
  const record = async (input: SendMessageInput) => (saved.push(input), withHistory(conversation(input.projectId, input.stage)));
  const losing = async (input: SendMessageInput) => (await record(input), Promise.reject(new Error('resposta perdida')));
  const thread = env.workflow.thread as unknown as Mock<typeof read>;
  thread.mockImplementation(read);
  env.workflow.send.mockImplementation(record);
  const open = async (project = 'A', loaded = true) => {
    const screen = env.open(project);
    screen.chat['thread'].set(loaded ? conversation(project, 'ata') : null);
    await vi.waitFor(() => expect(screen.chat['stageSkills']()).toHaveLength(2));
    return screen;
  };
  return { ...env, thread, open, saved, history, read, record, losing };
}
const gate = () => {
  let go!: () => void;
  let fail!: (error: Error) => void;
  const wait = new Promise<void>((resolve, reject) => ([go, fail] = [resolve, reject]));
  return { wait, go, fail };
};
const error = (chat: StageChat) => chat['failure']()?.detail ?? null;

it('sem conseguir ler a conversa, não envia; tentar de novo envia uma vez, mesmo perdendo a resposta', async () => {
  const { open, thread, workflow, saved, losing, read } = recorder();
  const { chat } = await open('A', false);
  thread.mockRejectedValue(new Error('leitura caiu'));
  workflow.send.mockImplementation(losing);
  chat['text'].set('Gere a ata');
  await chat['send']();
  expect([saved.length, error(chat), chat['text']()]).toEqual([0, 'leitura caiu', 'Gere a ata']);
  thread.mockImplementation(read);
  await chat['failure']()!.retry();
  expect([saved.length, error(chat), chat['text']()]).toEqual([1, null, '']);
});

it.each(['antes de voltar', 'depois de voltar'])('o envio falha %s: o erro espera na etapa dele, e repetir envia uma vez', async (when) => {
  const { open, workflow, saved } = recorder();
  const hold = gate();
  workflow.send.mockImplementationOnce(() => hold.wait as Promise<never>);
  const first = await open();
  first.chat['text'].set('Gere a ata');
  const sent = first.chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  first.leave();
  const early = when === 'depois de voltar' ? await open() : null;
  hold.fail(new Error('sem conexão'));
  await sent;
  const back = early ?? (await open());
  await back.chat['reload']('A', 'ata');
  expect([error(back.chat), back.chat['text'](), back.chat['sending']()]).toEqual(['sem conexão', 'Gere a ata', false]);
  expect(error((await open('B')).chat)).toBeNull();
  back.stage.set('requisitos');
  expect(error(back.chat)).toBeNull();
  back.stage.set('ata');
  await back.chat['failure']()!.retry();
  expect([saved.length, error(back.chat), back.chat['text']()]).toEqual([1, null, '']);
});

it('apagar o texto dispensa o erro: ele não volta com o próximo', async () => {
  const { open, workflow } = recorder();
  const { chat } = await open();
  workflow.send.mockRejectedValueOnce(new Error('sem conexão'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  expect(error(chat)).toBe('sem conexão');
  chat['text'].set('');
  expect(error(chat)).toBeNull();
  chat['text'].set('Outro');
  expect(error(chat)).toBeNull();
});

it.each(['provedores', 'leitura'] as const)('sair e voltar durante a espera de %s: avisa que não saiu, e repetir envia uma vez', async (step) => {
  const { open, workflow, thread, saved, read } = recorder();
  const hold = gate();
  const providers = workflow.providers;
  if (step === 'provedores') workflow.providers = () => hold.wait.then(providers);
  const first = await open('A', step === 'provedores');
  if (step === 'leitura') thread.mockImplementationOnce((p, s) => hold.wait.then(() => read(p, s)));
  first.chat['text'].set('Gere a ata');
  const sent = first.chat['send']();
  if (step === 'leitura') await vi.waitFor(() => expect(thread).toHaveBeenCalled());
  first.leave();
  const { chat } = await open();
  hold.go();
  await sent;
  expect([saved.length, chat['text'](), chat['sending']()]).toEqual([0, 'Gere a ata', false]);
  expect(error(chat)).toBe('Você saiu da etapa antes de o pedido ser enviado.');
  await chat['failure']()!.retry();
  expect([saved.length, error(chat), chat['text']()]).toEqual([1, null, '']);
});

it('resposta perdida com a pessoa fora: a releitura que acha o pedido limpa o campo sem acusar erro', async () => {
  const { open, workflow, thread, saved, losing } = recorder();
  const hold = gate();
  workflow.send.mockImplementationOnce((input) => hold.wait.then(() => losing(input)));
  const first = await open();
  first.chat['text'].set('Gere a ata');
  const sent = first.chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  first.leave();
  hold.go();
  await sent;
  // Voltar sem conseguir ler a conversa não pode dizer que o pedido não saiu.
  thread.mockRejectedValue(new Error('caiu'));
  const { chat } = await open();
  expect([saved.length, error(chat), chat['text']()]).toEqual([1, null, '']);
});

it('resposta perdida e releitura fora do ar, com a pessoa fora: cada repetição confere antes, e fica um pedido só', async () => {
  const { open, workflow, thread, saved, losing, read } = recorder();
  const hold = gate();
  workflow.send.mockImplementation((input) => hold.wait.then(() => losing(input)));
  const first = await open();
  first.chat['text'].set('Gere a ata');
  const sent = first.chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  first.leave();
  thread.mockRejectedValue(new Error('caiu'));
  hold.go();
  await sent;
  const screen = await open('A', false);
  const { chat } = screen;
  for (let i = 0; i < 3; i++) await chat['failure']()!.retry();
  expect([saved.length, chat['text']()]).toEqual([1, 'Gere a ata']);
  // Saiu de novo, no meio da conferência que acha o pedido.
  const check = gate();
  thread.mockImplementation((p, s) => check.wait.then(() => read(p, s)));
  const calls = thread.mock.calls.length;
  const again = chat['failure']()!.retry();
  await vi.waitFor(() => expect(thread).toHaveBeenCalledTimes(calls + 1));
  screen.stage.set('requisitos');
  screen.switched();
  screen.leave();
  check.go();
  await again;
  const back = await open();
  expect([saved.length, error(back.chat), back.chat['text']()]).toEqual([1, null, '']);
});

it('dois destinos ao mesmo tempo, um perde a resposta e o outro falha: um pedido de cada, e o erro só no que falhou', async () => {
  const { open, workflow, saved, losing } = recorder();
  const hold = gate();
  workflow.send
    .mockImplementationOnce((input) => hold.wait.then(() => losing(input)))
    .mockImplementationOnce(() => hold.wait.then(() => Promise.reject(new Error('sem conexão'))));
  const a = await open('A');
  a.chat['text'].set('Pedido de A');
  const sentA = a.chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalledTimes(1));
  a.leave();
  const b = await open('B');
  b.chat['text'].set('Pedido de B');
  const sentB = b.chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalledTimes(2));
  hold.go();
  await Promise.all([sentA, sentB]);
  expect([error(b.chat), b.chat['text']()]).toEqual(['sem conexão', 'Pedido de B']);
  await Promise.all([b.chat['failure']()!.retry(), b.chat['send']()]);
  const back = await open('A');
  expect([error(back.chat), back.chat['text']()]).toEqual([null, '']);
  expect(saved.map((s) => s.text)).toEqual(['Pedido de A', 'Pedido de B']);
});

it('campo apagado com o envio a caminho: a falha aparece assim mesmo, e só apagar depois de vê-la a dispensa', async () => {
  const { open, workflow } = recorder();
  const hold = gate();
  workflow.send.mockImplementationOnce(() => hold.wait as Promise<never>);
  const { chat } = await open();
  chat['text'].set('Gere a ata');
  const sent = chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  chat['text'].set('');
  hold.fail(new Error('sem conexão'));
  await sent;
  expect(error(chat)).toBe('sem conexão');
  expect(chat['failure']()!.hint).toBe('Repete “Gere a ata” com /ata no Claude. O campo não muda.');
  chat['text'].set('Outro');
  expect(error(chat)).toBe('sem conexão');
  chat['text'].set('');
  expect(error(chat)).toBeNull();
});

it.each(['aceite', 'conversa'])('sair durante a espera de %s: nada sai, o erro explica, e repetir envia uma vez', async (step) => {
  const { open, workflow, saved } = recorder();
  const hold = gate();
  const accepted = await workflow.providers();
  const first = await open();
  first.chat['text'].set('Gere a ata');
  let sent: Promise<void>;
  if (step === 'aceite') {
    Object.assign(workflow, { acceptConsent: () => hold.wait.then(() => accepted) });
    await vi.waitFor(() => expect(first.chat['providers']()).toHaveLength(1));
    first.chat['providers'].update((all) => all.map((p) => ({ ...p, consentAcceptedAt: null })));
    await first.chat['send']();
    expect(first.chat['consentFor']()).not.toBeNull();
    sent = first.chat['accept']();
  } else {
    first.chat['loading'] = hold.wait;
    sent = first.chat['send']();
  }
  first.leave();
  const { chat } = await open();
  hold.go();
  await sent;
  expect([saved.length, chat['text'](), error(chat)]).toEqual([0, 'Gere a ata', 'Você saiu da etapa antes de o pedido ser enviado.']);
  await chat['failure']()!.retry();
  expect([saved.length, chat['text']()]).toEqual([1, '']);
});

it('repetir a execução que falhou, com a resposta perdida: insistir não grava outro pedido nem mexe no campo', async () => {
  const { open, workflow, thread, saved, losing, read } = recorder();
  const { chat } = await open();
  const broken = { ...said('e', 'Caiu.'), role: 'erro' } as ChatMessage;
  chat['thread'].set(view([said('0', 'Gere a ata'), broken]));
  chat['text'].set('rascunho');
  workflow.send.mockImplementation(losing);
  thread.mockRejectedValue(new Error('caiu'));
  await chat['retryRun']();
  expect(error(chat)).toBe('resposta perdida');
  await chat['failure']()!.retry();
  thread.mockImplementation(async (p, s) => {
    const now = await read(p, s);
    return { ...now, messages: [said('0', 'Gere a ata'), broken, ...now.messages.map((m) => ({ ...m, id: 'novo' }))] };
  });
  await chat['failure']()!.retry();
  expect([saved.length, error(chat), chat['text']()]).toEqual([1, null, 'rascunho']);
});

const broken = { ...said('e', 'Caiu.'), role: 'erro' } as ChatMessage;
const ready = { installed: true, loggedIn: true, consentAcceptedAt: '2026-12-25' };
const both = async (): Promise<Partial<ProviderStatus>[]> => [{ id: 'claude', ...ready }, { id: 'codex', ...ready }];

const combine = <A, B, C, D>(a: A[], b: B[], c: C[], d: D[]) =>
  a.flatMap((w) => b.flatMap((x) => c.flatMap((y) => d.map((z) => [w, x, y, z] as [A, B, C, D]))));

// A tabela do envio: o pedido inteiro, em cada forma de sair e em cada fim.
it.each(
  combine(
    ['mensagem', 'revisão', 'execução repetida'] as const,
    ['Início', 'outra etapa', 'outro projeto'] as const,
    ['falha antes de gravar', 'falha depois de gravar', 'resposta atrasada'] as const,
    ['fora', 'de volta'] as const,
  ),
)('%s, saindo para %s, %s com a pessoa %s: um pedido só, com tudo do original', async (kind, way, end, where) => {
  const { open, workflow, thread, saved, history, choice, record, losing } = recorder();
  workflow.providers = both;
  Object.assign(choice, { model: 'grande', effort: 'high' });
  const text = { mensagem: 'Liste', revisão: 'Revise o trecho', 'execução repetida': 'Gere a ata' }[kind];
  const rerun = kind === 'execução repetida';
  if (rerun) {
    history.push(said('0', text), broken);
    localStorage.setItem('lintel.pedido.A/ata', JSON.stringify({ runId: 'r1', skill: 'pendencias', provider: 'codex', ...choice }));
  }
  const arrive = async () => {
    const screen = await open();
    screen.switched();
    await screen.chat['loading'];
    return screen;
  };
  const first = await arrive();
  if (!rerun) {
    first.chat['pickSkill']('pendencias');
    first.chat['chosen'].set('codex');
  }
  first.chat['text'].set(kind === 'mensagem' ? text : 'RASCUNHO');
  const hold = gate();
  const ends = { 'falha antes de gravar': () => Promise.reject(new Error('caiu')), 'falha depois de gravar': losing, 'resposta atrasada': record };
  workflow.send.mockImplementationOnce((input) => hold.wait.then(() => ends[end](input)));
  const sent = kind === 'mensagem' ? first.chat['send']() : rerun ? first.chat['retryRun']() : first.chat.sendReview(text);
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalledTimes(1));
  const finish = async () => {
    if (end === 'falha depois de gravar') thread.mockRejectedValueOnce(new Error('releitura caiu'));
    hold.go();
    await sent;
  };
  if (way === 'Início') first.leave();
  else {
    if (way === 'outra etapa') first.stage.set('requisitos');
    else first.projectId.set('B');
    first.switched();
    await first.chat['loading'];
  }
  // Mexer no modelo enquanto isso não muda o pedido que já foi feito.
  Object.assign(choice, { model: 'pequeno', effort: 'low' });
  if (where === 'fora') await finish();
  if (way !== 'Início') expect([error(first.chat), first.chat['text'](), first.chat['sending']()]).toEqual([null, '', false]);
  let back = first;
  if (way === 'Início') back = await arrive();
  else {
    first.stage.set('ata');
    first.projectId.set('A');
    first.switched();
    await first.chat['loading'];
  }
  if (where === 'de volta') await finish();
  if (end === 'falha antes de gravar') {
    expect([saved.length, error(back.chat)]).toEqual([0, 'caiu']);
    if (!rerun) expect([back.chat['text'](), back.chat['skill'](), back.chat['provider']()]).toEqual([text, 'pendencias', 'codex']);
  }
  await back.chat['failure']()?.retry();
  expect(saved).toEqual([{ projectId: 'A', stage: 'ata', text, skill: 'pendencias', provider: 'codex', model: 'grande', effort: 'high' }]);
  expect([error(back.chat), back.chat['sending'](), back.chat['text']()]).toEqual([null, false, kind === 'mensagem' ? '' : 'RASCUNHO']);
});

// A outra metade da matriz: o pedido chegou sem a tela saber, e a pessoa sai enquanto ele é repetido.
it.each(
  combine(
    ['mensagem', 'mensagem pelo botão de enviar', 'execução repetida'] as const,
    ['Início', 'outra etapa', 'outro projeto'] as const,
    ['a consulta aos provedores', 'a releitura'] as const,
    ['fora', 'de volta'] as const,
  ),
)('repetir %s e sair para %s durante %s, terminando com a pessoa %s: sem erro falso nem segundo pedido', async (kind, way, step, where) => {
  const { open, workflow, thread, saved, history, losing, read } = recorder();
  const rerun = kind === 'execução repetida';
  if (rerun) history.push(said('0', 'Gere a ata'), broken);
  let screen = await open();
  const settle = async () => {
    screen.switched();
    await screen.chat['loading'];
  };
  const goOut = async () => {
    if (way === 'Início') return screen.leave();
    if (way === 'outra etapa') screen.stage.set('requisitos');
    else screen.projectId.set('B');
    await settle();
  };
  const comeBack = async () => {
    if (way === 'Início') screen = await open();
    screen.stage.set('ata');
    screen.projectId.set('A');
    await settle();
  };
  await settle();
  workflow.send.mockImplementationOnce(losing);
  thread.mockRejectedValueOnce(new Error('releitura caiu'));
  screen.chat['text'].set(rerun ? 'RASCUNHO' : 'Gere a ata');
  await (rerun ? screen.chat['retryRun']() : screen.chat['send']());
  expect([saved.length, error(screen.chat)]).toEqual([1, 'resposta perdida']);

  const hold = gate();
  const providers = workflow.providers;
  const calls = thread.mock.calls.length;
  if (step === 'a releitura') thread.mockImplementationOnce((p, s) => hold.wait.then(() => read(p, s)));
  else workflow.providers = () => hold.wait.then(providers);
  const again = kind === 'mensagem pelo botão de enviar' ? screen.chat['send']() : screen.chat['failure']()!.retry();
  if (step === 'a releitura') await vi.waitFor(() => expect(thread).toHaveBeenCalledTimes(calls + 1));
  await goOut();
  // Ao voltar, a leitura da conversa acha o pedido enquanto a repetição ainda espera.
  await comeBack();
  if (where === 'fora') await goOut();
  hold.go();
  await again;
  if (where === 'fora') await comeBack();
  expect([error(screen.chat), screen.chat['sending'](), screen.chat['text']()]).toEqual([null, false, rerun ? 'RASCUNHO' : '']);
  await screen.chat['failure']()?.retry();
  expect(saved).toHaveLength(1);
});

it.each(['Início', 'outra etapa', 'outro projeto'])('sai para %s, e a própria releitura da repetição acha o pedido: sem erro falso', async (way) => {
  const { open, workflow, thread, saved, losing, read } = recorder();
  const screen = await open();
  workflow.send.mockImplementationOnce(losing);
  thread.mockRejectedValueOnce(new Error('releitura caiu'));
  screen.chat['text'].set('Gere a ata');
  await screen.chat['send']();
  const hold = gate();
  const calls = thread.mock.calls.length;
  thread.mockImplementationOnce((p, s) => hold.wait.then(() => read(p, s)));
  const again = screen.chat['failure']()!.retry();
  await vi.waitFor(() => expect(thread).toHaveBeenCalledTimes(calls + 1));
  if (way === 'Início') screen.leave();
  else {
    if (way === 'outra etapa') screen.stage.set('requisitos');
    else screen.projectId.set('B');
    screen.switched();
  }
  hold.go();
  await again;
  thread.mockRejectedValue(new Error('fora do ar'));
  const back = await open();
  expect([saved.length, error(back.chat), back.chat['text']()]).toEqual([1, null, '']);
});

it('só o modelo ou o raciocínio mudou: a legenda diz qual será usado', async () => {
  const { open, workflow, choice, history } = recorder();
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  Object.assign(choice, { model: 'grande', effort: 'high' });
  const { chat } = await open();
  chat['text'].set('Liste');
  await chat['send']();
  expect(chat['failure']()!.hint).toBe('O texto continua no campo.');
  Object.assign(choice, { effort: 'low' });
  chat['text'].set('Liste ');
  chat['text'].set('Liste');
  expect(chat['failure']()!.hint).toBe('Repete “Liste” com /ata no Claude (modelo grande, raciocínio alto).');
  Object.assign(choice, { model: undefined, effort: undefined });
  await chat['send']();
  history.push(said('m0', 'Liste'), broken);
  chat['thread'].set(view([said('m0', 'Liste'), broken]));
  expect(chat['how'](chat['rerun']()!)).toBe('/ata no Claude');
  Object.assign(choice, { model: 'pequeno' });
  expect(chat['how'](chat['rerun']()!)).toBe('/ata no Claude (modelo padrão, raciocínio padrão)');
});

it('sair e voltar com rascunho traz a skill e o provedor escolhidos; sem rascunho, os da etapa', async () => {
  const { open, workflow } = recorder();
  workflow.providers = both;
  const first = await open();
  first.chat['pickSkill']('pendencias');
  first.chat['chosen'].set('codex');
  first.chat['text'].set('Liste');
  first.leave();
  const back = await open();
  back.switched();
  expect([back.chat['skill'](), back.chat['provider']()]).toEqual(['pendencias', 'codex']);
  back.chat['text'].set('');
  back.leave();
  const empty = await open();
  empty.switched();
  await empty.chat['loading'];
  expect([empty.chat['skill'](), empty.chat['provider']()]).toEqual(['ata', 'claude']);
});

it('mudou o campo e os seletores depois da falha: repetir manda o antigo e enviar manda o novo', async () => {
  const { open, workflow, saved } = recorder();
  workflow.providers = both;
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  const { chat } = await open();
  chat['text'].set('Liste');
  await chat['send']();
  expect(chat['failure']()!.hint).toBe('O texto continua no campo.');
  chat['pickSkill']('pendencias');
  expect(chat['failure']()!.hint).toBe('Repete “Liste” com /ata no Claude.');
  chat['chosen'].set('codex');
  chat['text'].set('Compare');
  await chat['failure']()!.retry();
  expect([chat['text'](), chat['skill'](), chat['provider'](), error(chat)]).toEqual(['Compare', 'pendencias', 'codex', null]);
  await chat['send']();
  expect(saved.map((s) => [s.text, s.skill, s.provider])).toEqual([['Liste', 'ata', 'claude'], ['Compare', 'pendencias', 'codex']]);
});

it.each(['sumiu', 'sem login', 'sem instalar', 'sem consentimento'])('provedor do pedido %s: repetir avisa, não manda a outro', async (what) => {
  const { open, workflow, saved } = recorder();
  workflow.providers = both;
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  const { chat } = await open();
  chat['chosen'].set('codex');
  chat['text'].set('Liste');
  await chat['send']();
  const change = { sumiu: null, 'sem login': { loggedIn: false }, 'sem instalar': { installed: false }, 'sem consentimento': { consentAcceptedAt: null } }[what];
  workflow.providers = async () => [{ id: 'claude', ...ready }, ...(change ? [{ id: 'codex' as const, ...ready, ...change }] : [])];
  await chat['failure']()!.retry();
  expect(saved).toEqual([]);
  if (what === 'sem consentimento') {
    expect(chat['consentFor']()?.status.id).toBe('codex');
    // Recusar o aviso não perde o pedido que falhou.
    chat['consentFor'].set(null);
    expect(error(chat)).toBe('caiu');
  } else expect(error(chat)).toBe('O Codex não está instalado ou logado. O pedido não foi mandado a outro.');
  workflow.providers = both;
  chat['providersLoad'] = null;
  await chat['failure']()!.retry();
  expect(saved.map((s) => s.provider)).toEqual(['codex']);
});

it('apagar o campo durante a repetição e recusar o aviso não perde o pedido que falhou', async () => {
  const { open, workflow } = recorder();
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  const { chat } = await open();
  chat['text'].set('Liste');
  await chat['send']();
  workflow.providers = async () => [{ id: 'claude', ...ready, consentAcceptedAt: null }];
  const again = chat['failure']()!.retry();
  chat['text'].set('');
  await again;
  expect(chat['consentFor']()).not.toBeNull();
  chat['consentFor'].set(null);
  expect(error(chat)).toBe('caiu');
});

it('a skill escolhida saiu da etapa: avisa uma vez em vez de trocar calado', async () => {
  const { open, saved } = recorder();
  const { chat } = await open();
  chat['pickSkill']('sumida');
  chat['text'].set('Liste');
  await chat['send']();
  expect([saved.length, error(chat)]).toEqual([0, 'A skill /sumida não está disponível nesta etapa. Sem ela, o pedido sai com /ata.']);
  await chat['failure']()!.retry();
  expect(saved.map((s) => s.skill)).toEqual(['ata']);
});

it('enviar antes de as skills chegarem espera por elas, e usa a da etapa', async () => {
  const { open, workflow } = setup();
  const hold = gate();
  const skills = workflow.skills;
  workflow.skills = () => hold.wait.then(skills);
  const { chat } = open();
  chat['text'].set('Liste');
  const sent = chat['send']();
  hold.go();
  await sent;
  expect(workflow.send.mock.calls.map(([input]) => input.skill)).toEqual(['ata']);
});

it.each(['repetir', 'enviar outro', 'recarregar', 'revisão'])('a falha ao repetir a execução some quando dá certo por: %s', async (path) => {
  const { open, workflow, thread, losing } = recorder();
  const { chat } = await open();
  const old = view([said('0', 'Gere a ata'), broken]);
  const after = view([said('0', 'Gere a ata'), broken, said('n', 'Gere a ata')], running);
  chat['thread'].set(old);
  thread.mockResolvedValue(old);
  if (path === 'recarregar') {
    workflow.send.mockImplementationOnce(losing);
    thread.mockRejectedValueOnce(new Error('caiu'));
  } else workflow.send.mockRejectedValueOnce(new Error('caiu'));
  await chat['retryRun']();
  expect(error(chat)).not.toBeNull();
  workflow.send.mockImplementation(async () => after);
  if (path === 'repetir') await chat['failure']()!.retry();
  if (path === 'enviar outro') {
    chat['text'].set('Outro');
    await chat['send']();
  }
  if (path === 'recarregar') {
    thread.mockResolvedValue(after);
    await chat['reload']('A', 'ata');
  }
  if (path === 'revisão') await chat.sendReview('Revise');
  expect(error(chat)).toBeNull();
});

it('a tela nova já reconheceu o pedido: a antiga, que não conseguiu reler, não acusa erro', async () => {
  const { open, workflow, thread, saved, read, losing } = recorder();
  const first = await open();
  first.chat['text'].set('Gere a ata');
  const send = gate();
  const reread = gate();
  workflow.send.mockImplementationOnce((input) => send.wait.then(() => losing(input)));
  const sent = first.chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  first.leave();
  const { chat } = await open();
  thread.mockClear();
  thread.mockImplementationOnce(() => reread.wait as Promise<never>).mockImplementation(read);
  send.go();
  await vi.waitFor(() => expect(thread).toHaveBeenCalledTimes(1));
  await chat['reload']('A', 'ata');
  reread.fail(new Error('caiu'));
  await sent;
  expect([saved.length, error(chat), chat['text']()]).toEqual([1, null, '']);
});

it('uma leitura pedida antes de o envio se perder não prova que ele não chegou', async () => {
  const { open, workflow, thread, saved, losing, read } = recorder();
  const { chat } = await open();
  const send = gate();
  const early = gate();
  workflow.send.mockImplementationOnce((input) => send.wait.then(() => losing(input)));
  chat['text'].set('Gere a ata');
  const sent = chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  const before = await read('A', 'ata');
  thread.mockImplementationOnce(() => early.wait.then(() => before)).mockRejectedValueOnce(new Error('releitura caiu'));
  const reading = chat['reload']('A', 'ata');
  send.go();
  await sent;
  early.go();
  await reading;
  expect(error(chat)).toBe('resposta perdida');
  await chat['failure']()!.retry();
  expect([saved.length, error(chat), chat['text']()]).toEqual([1, null, '']);
});

it('a leitura inicial falha, mas o envio lê de novo e sai: o erro de carga não fica sobre a conversa', async () => {
  const { open, thread, saved } = recorder();
  const { chat } = await open('A', false);
  const hold = gate();
  thread.mockImplementationOnce(() => hold.wait as Promise<never>);
  chat['loading'] = chat['reload']('A', 'ata');
  chat['text'].set('Gere a ata');
  const sent = chat['send']();
  hold.fail(new Error('leitura caiu'));
  await sent;
  expect([saved.length, error(chat)]).toEqual([1, null]);
});

it('a conversa que falha ao carregar durante o envio é a que ele traz: o erro de carga some', async () => {
  const { open, workflow, thread, record } = recorder();
  const { chat } = await open();
  const hold = gate();
  workflow.send.mockImplementationOnce((input) => hold.wait.then(() => record(input)));
  chat['text'].set('Gere a ata');
  const sent = chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  thread.mockRejectedValueOnce(new Error('leitura caiu'));
  await chat['reload']('A', 'ata');
  expect(error(chat)).toBe('leitura caiu');
  hold.go();
  await sent;
  expect(error(chat)).toBeNull();
});

it('a resposta atrasada não desfaz o que a tela já leu depois dela', async () => {
  const { open, workflow } = recorder();
  const { chat } = await open();
  const hold = gate();
  const asked = said('1', 'Gere a ata');
  workflow.send.mockImplementationOnce(() => hold.wait.then(() => view([asked], running)));
  chat['text'].set('Gere a ata');
  const sent = chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  const done = view([asked, { ...said('2', 'Feito.'), role: 'agente' } as ChatMessage]);
  chat['thread'].set(done);
  hold.go();
  await sent;
  expect([chat['thread'](), chat['text']()]).toEqual([done, '']);
});

it('repetir a execução manda o provedor e o modelo do pedido, não os dos seletores', async () => {
  const { open, workflow, saved, choice } = recorder();
  workflow.providers = both;
  Object.assign(choice, { model: 'grande', effort: 'high' });
  const { chat } = await open();
  chat['pickSkill']('pendencias');
  chat['chosen'].set('codex');
  chat['text'].set('Liste');
  await chat['send']();
  // O texto do pedido não vai ao disco.
  expect(JSON.stringify(vi.mocked(localStorage.setItem).mock.calls)).not.toContain('Liste');
  chat['thread'].set(view([said('m0', 'Liste'), broken]));
  Object.assign(choice, { model: 'pequeno', effort: 'low' });
  chat['pickSkill']('ata');
  chat['chosen'].set('claude');
  await chat['retryRun']();
  expect(saved).toHaveLength(2);
  expect(saved[1]).toEqual(saved[0]);
});

it('o agente começou a trabalhar sem a tela saber: o pedido repetido espera e diz por quê', async () => {
  const { open, workflow, thread, saved } = recorder();
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  const { chat } = await open();
  chat['text'].set('Liste');
  await chat['send']();
  chat['text'].set('Outro');
  chat['thread'].set(null);
  thread.mockResolvedValue(view([], running));
  await chat['failure']()!.retry();
  expect([saved.length, error(chat), chat['text']()]).toEqual([0, 'O agente já está trabalhando nesta etapa.', 'Outro']);
});
