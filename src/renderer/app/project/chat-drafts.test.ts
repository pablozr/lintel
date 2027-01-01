/// <reference lib="dom" />
import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { afterEach, beforeEach, expect, it, vi, type Mock } from 'vitest';
import type { ChatMessage, RunEvent, SendMessageInput, StageId, ThreadView } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Appearance } from '../core/appearance';
import { ChatDrafts } from '../core/chat-drafts';
import { Models } from '../core/models';
import { Workspace } from '../core/workspace';
import { Recorder } from '../meetings/recorder';
import { StageChat } from './stage-chat';

// Sair para o Início destrói a conversa; voltar cria outra. Os efeitos, que leem o DOM, não rodam aqui.
vi.mock('@angular/core', async (original) => ({ ...await original<typeof import('@angular/core')>(), effect: vi.fn() }));

beforeEach(() => void vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() }));
afterEach(() => void vi.unstubAllGlobals());

const said = (id: string, text: string) => ({ id, role: 'voce', text, runId: 'r1', provider: 'claude' }) as ChatMessage;
const view = (messages: ChatMessage[] = [], activeRun: ThreadView['activeRun'] = null): ThreadView =>
  ({ projectId: 'A', stage: 'ata', provider: 'claude', messages, activeRun });
const running = { id: 'r1', state: 'rodando' } as ThreadView['activeRun'];

function setup() {
  const workflow = {
    thread: vi.fn(async () => view()),
    skills: async () => [{ name: 'ata' }],
    getSettings: async () => null,
    onEvent: (_listener: (event: RunEvent) => void) => () => {},
    providers: async () => [{ id: 'claude', consentAcceptedAt: '2026-12-25' }],
    send: vi.fn(async (input: SendMessageInput) => view([said('1', input.text)], running)),
  };
  const providers = [
    { provide: LINTEL_API, useValue: { workflow } },
    { provide: Workspace, useValue: {} },
    { provide: Models, useValue: { choice: () => ({}) } },
    { provide: Appearance, useValue: { reducedMotion: () => true } },
    ...[Recorder, ElementRef].map((provide) => ({ provide, useValue: {} })),
  ];
  const app = Injector.create({ providers: [{ provide: ChatDrafts }] });
  const open = (project = 'A', at: StageId = 'ata') => {
    const screen = Injector.create({ providers, parent: app }) as Injector & { destroy(): void };
    const chat = runInInjectionContext(screen, () => new StageChat());
    const stage = signal(at);
    Object.assign(chat, {
      projectId: signal(project),
      stage,
      scroller: signal({ nativeElement: {} }),
      rodape: signal({ nativeElement: { getBoundingClientRect: () => ({ top: 0 }) } }),
      entrada: signal({ nativeElement: { focus: () => {} } }),
    });
    chat['thread'].set(view());
    return { chat, stage, leave: () => screen.destroy() };
  };
  return { workflow, open };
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
  await vi.waitFor(() => expect(first.chat['stageSkills']()).toHaveLength(1));
  first.chat['text'].set('Gere a ata');
  const sent = first.chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  first.leave();
  workflow.thread.mockResolvedValue(view([said('1', 'Gere a ata')]));
  const { chat } = open();
  await chat['reload']('A', 'ata');
  await vi.waitFor(() => expect(chat['stageSkills']()).toHaveLength(1));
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
  const conversation = (projectId: string, stage: StageId): ThreadView => ({
    ...view(saved.flatMap((s, i) => (s.projectId === projectId && s.stage === stage ? [said(`m${i}`, s.text)] : []))),
    projectId,
    stage,
  });
  const read = async (projectId: string, stage: StageId) => conversation(projectId, stage);
  const record = async (input: SendMessageInput) => (saved.push(input), conversation(input.projectId, input.stage));
  const losing = async (input: SendMessageInput) => (await record(input), Promise.reject(new Error('resposta perdida')));
  const thread = env.workflow.thread as unknown as Mock<typeof read>;
  thread.mockImplementation(read);
  env.workflow.send.mockImplementation(record);
  const open = async (project = 'A', loaded = true) => {
    const screen = env.open(project);
    screen.chat['thread'].set(loaded ? conversation(project, 'ata') : null);
    await vi.waitFor(() => expect(screen.chat['stageSkills']()).toHaveLength(1));
    return screen;
  };
  return { ...env, thread, open, saved, read, record, losing };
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
  const { chat } = await open('A', false);
  for (let i = 0; i < 3; i++) await chat['failure']()!.retry();
  expect([saved.length, chat['text']()]).toEqual([1, 'Gere a ata']);
  // Saiu de novo, no meio da conferência que acha o pedido.
  const check = gate();
  thread.mockImplementation((p, s) => check.wait.then(() => read(p, s)));
  const again = chat['failure']()!.retry();
  chat['stage' as never] = (() => 'requisitos') as never;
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

it('campo apagado com o envio a caminho: a falha não aparece no texto seguinte', async () => {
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
  chat['text'].set('Outro');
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
