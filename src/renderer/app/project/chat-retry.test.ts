/// <reference lib="dom" />
import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ChatMessage, RunEvent, SendMessageInput, StageId, ThreadView } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Appearance } from '../core/appearance';
import { ChatDrafts } from '../core/chat-drafts';
import { Models } from '../core/models';
import { Workspace } from '../core/workspace';
import { Recorder } from '../meetings/recorder';
import { StageChat } from './stage-chat';

// Estes testes acionam os comandos sem montar a janela ou os efeitos que leem o DOM.
vi.mock('@angular/core', async (original) => ({ ...await original<typeof import('@angular/core')>(), effect: vi.fn() }));

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) });
});
afterEach(() => void vi.unstubAllGlobals());

const said = (id: string, role: ChatMessage['role'], text: string, runId = 'r1') => ({ id, role, text, runId, provider: 'claude' }) as ChatMessage;
const view = (messages: ChatMessage[] = [], extra: Partial<ThreadView> = {}): ThreadView => ({
  projectId: 'A',
  stage: 'ata',
  provider: 'claude',
  messages,
  activeRun: null,
  ...extra,
});
const failed = () => view([said('1', 'voce', 'Gere a ata'), said('2', 'erro', 'A conexão caiu.')]);
const running = { id: 'r2', state: 'rodando' } as ThreadView['activeRun'];

function setup(initial: ThreadView = view()) {
  const projectId = signal('A');
  const stage = signal<StageId>('ata');
  const status = { id: 'claude', consentAcceptedAt: '2026-12-25' };
  const workflow = {
    thread: vi.fn(async () => initial),
    skills: async () => ['eco', 'ata', 'pendencias'].map((name) => ({ name })),
    getSettings: async () => null,
    onEvent: (_listener: (event: RunEvent) => void) => () => {},
    providers: vi.fn(async () => [status]),
    acceptConsent: vi.fn(async () => [{ ...status, consentAcceptedAt: '2026-12-30' }]),
    send: vi.fn(async (input: SendMessageInput) =>
      view([...initial.messages, said('9', 'voce', input.text.trim(), 'r9')], { activeRun: running }),
    ),
    cancel: vi.fn(async () => {}),
  };
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { workflow } },
    { provide: ChatDrafts },
    { provide: Workspace, useValue: {} },
    { provide: Models, useValue: { choice: () => ({}) } },
    { provide: Appearance, useValue: { reducedMotion: () => true } },
    ...[Recorder, ElementRef].map((provide) => ({ provide, useValue: {} })),
  ] });
  const chat = runInInjectionContext(injector, () => new StageChat());
  Object.assign(chat, {
    projectId,
    stage,
    scroller: signal({ nativeElement: {} }),
    rodape: signal({ nativeElement: { getBoundingClientRect: () => ({ top: 0 }) } }),
    entrada: signal({ nativeElement: { focus: () => {} } }),
  });
  chat['thread'].set(initial);
  return { chat, workflow, stage, projectId, status };
}

const retry = (chat: StageChat) => chat['failure']()!.retry!();
/** O catálogo de skills chega depois da tela; antes dele, a skill do pedido é outra. */
const ready = (chat: StageChat) => vi.waitFor(() => expect(chat['stageSkills']()).toHaveLength(3));

it('envio que falha: diz o que houve, mantém o texto e oferece repetir', async () => {
  const { chat, workflow } = setup();
  workflow.send.mockRejectedValueOnce(new Error('sem conexão'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  expect(chat['failure']()).toMatchObject({ title: 'Não deu para enviar o pedido', detail: 'sem conexão' });
  expect(chat['failure']()!.retry).not.toBeNull();
  expect(chat['text']()).toBe('Gere a ata');
  expect(workflow.send).toHaveBeenCalledTimes(1);
});

it('tentar de novo envia uma vez, mesmo com dois cliques', async () => {
  const { chat, workflow } = setup();
  workflow.send.mockRejectedValueOnce(new Error('sem conexão'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  const click = chat['failure']()!.retry;
  await Promise.all([click(), click()]);
  expect(workflow.send).toHaveBeenCalledTimes(2);
  expect(chat['failure']()).toBeNull();
  expect(chat['text']()).toBe('');
});

it('se o pedido chegou e só a resposta se perdeu, não manda outro', async () => {
  const { chat, workflow } = setup();
  workflow.send.mockRejectedValueOnce(new Error('resposta perdida'));
  workflow.thread.mockResolvedValue(view([said('5', 'voce', 'Gere a ata')], { activeRun: running }));
  chat['text'].set('Gere a ata');
  await chat['send']();
  expect(chat['failure']()).toBeNull();
  expect(chat['text']()).toBe('');
  expect(workflow.send).toHaveBeenCalledTimes(1);
});

it('sem conseguir conferir na hora, confere antes de repetir', async () => {
  const { chat, workflow } = setup();
  await ready(chat);
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  workflow.thread.mockRejectedValueOnce(new Error('caiu'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  workflow.thread.mockResolvedValue(view([said('5', 'voce', 'Gere a ata')]));
  await retry(chat);
  expect(workflow.send).toHaveBeenCalledTimes(1);
  expect(chat['text']()).toBe('');
});

it('execução que terminou em erro: repete a última mensagem da pessoa, sem mexer no campo', async () => {
  const { chat, workflow } = setup(failed());
  await ready(chat);
  chat['text'].set('rascunho');
  expect(chat['retryable']()?.id).toBe('2');
  await Promise.all([chat['retryRun'](), chat['retryRun']()]);
  expect(workflow.send).toHaveBeenCalledTimes(1);
  expect(workflow.send).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'A', stage: 'ata', text: 'Gere a ata', skill: 'ata' }));
  expect(chat['text']()).toBe('rascunho');
  expect(chat['retryable']()).toBeNull();
});

it('nunca reenvia sozinho', () => {
  const { workflow } = setup(failed());
  expect(workflow.send).not.toHaveBeenCalled();
});

it('repete com a skill do pedido, não com a do seletor', async () => {
  const { chat, workflow } = setup();
  await ready(chat);
  chat['text'].set('/pendencias');
  await chat['send']();
  chat['thread'].set(view([said('9', 'voce', 'Rode a skill pendencias.', 'r9'), said('10', 'erro', 'caiu', 'r9')]));
  await chat['retryRun']();
  expect(workflow.send).toHaveBeenLastCalledWith(expect.objectContaining({ skill: 'pendencias', text: 'Rode a skill pendencias.' }));
});

it('com execução ativa não há o que repetir', async () => {
  const { chat, workflow } = setup({ ...failed(), activeRun: running });
  expect(chat['retryable']()).toBeNull();
  await chat['retryRun']();
  expect(workflow.send).not.toHaveBeenCalled();
});

it('erro antigo, com conversa depois, não oferece repetir', () => {
  const { chat } = setup(view([...failed().messages, said('3', 'sistema', 'Execução cancelada antes de começar.')]));
  expect(chat['retryable']()).toBeNull();
});

it.each([['etapa', 'A', 'requisitos'], ['projeto', 'B', 'ata']] as const)('trocar de %s não deixa repetir para o lugar errado', async (_what, project, next) => {
  const { chat, workflow, stage, projectId } = setup(failed());
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  const stale = chat['failure']()!.retry!;
  projectId.set(project);
  stage.set(next);
  // Antes mesmo de o efeito limpar a conversa antiga, nada dela vale aqui.
  expect(chat['failure']()).toBeNull();
  expect(chat['retryable']()).toBeNull();
  await stale();
  await chat['retryRun']();
  expect(workflow.send).toHaveBeenCalledTimes(1);
});

it('sem consentimento, repetir abre o aviso e não envia; aceito, envia uma vez sem apagar o campo', async () => {
  const { chat, workflow, status } = setup(failed());
  workflow.providers.mockResolvedValue([{ ...status, consentAcceptedAt: '' }]);
  chat['providers'].set([]);
  chat['providersLoad' as never] = null as never;
  chat['text'].set('rascunho');
  await chat['retryRun']();
  expect(chat['consentFor']()?.status.id).toBe('claude');
  await chat['retryRun']();
  expect(workflow.send).not.toHaveBeenCalled();
  await chat['accept']();
  expect(workflow.send).toHaveBeenCalledTimes(1);
  expect(chat['text']()).toBe('rascunho');
});

it('falha ao repetir aparece no mesmo bloco, e repetir de novo funciona', async () => {
  const { chat, workflow } = setup(failed());
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  await chat['retryRun']();
  expect(chat['failure']()?.title).toBe('Não deu para enviar o pedido');
  expect(chat['failure']()?.hint).toBe('Repete “Gere a ata” com /ata no Claude. O campo não muda.');
  await retry(chat);
  expect(workflow.send).toHaveBeenCalledTimes(2);
  expect(chat['failure']()).toBeNull();
});

it('falha ao cancelar ou ao carregar a conversa nunca envia nada', async () => {
  const { chat, workflow } = setup();
  chat['text'].set('rascunho');
  workflow.cancel.mockRejectedValueOnce(new Error('x'));
  await chat['cancel']('r1');
  expect(chat['failure']()?.title).toBe('Não deu para cancelar a execução');
  await retry(chat);
  workflow.thread.mockRejectedValueOnce(new Error('x'));
  await chat['reload']('A', 'ata');
  expect(chat['failure']()?.title).toBe('Não deu para carregar a conversa');
  await retry(chat);
  expect(workflow.send).not.toHaveBeenCalled();
});

it('logo depois de trocar de etapa, uma mensagem antiga igual não conta como o pedido entregue', async () => {
  const { chat, workflow, stage } = setup();
  stage.set('requisitos');
  // A conversa da etapa nova ainda não chegou: a da anterior segue na memória.
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  workflow.thread.mockResolvedValue(view([said('5', 'voce', 'Gere a ata')], { stage: 'requisitos' }));
  chat['text'].set('Gere a ata');
  await chat['send']();
  expect(chat['failure']()?.detail).toBe('caiu');
  expect(chat['text']()).toBe('Gere a ata');
});

it('se aceitar o aviso falha, tentar de novo volta a pedir o consentimento', async () => {
  const { chat, workflow, status } = setup();
  workflow.providers.mockResolvedValue([{ ...status, consentAcceptedAt: '' }]);
  workflow.acceptConsent.mockRejectedValueOnce(new Error('disco cheio'));
  chat['providersLoad' as never] = null as never;
  chat['text'].set('Gere a ata');
  await chat['send']();
  await chat['accept']();
  await retry(chat);
  expect(chat['consentFor']()?.status.id).toBe('claude');
  expect(workflow.send).not.toHaveBeenCalled();
  expect(chat['text']()).toBe('Gere a ata');
});

it('envio que falha depois de trocar de etapa não aparece na etapa nova', async () => {
  const { chat, workflow, stage } = setup();
  let fail = (_error: Error) => {};
  workflow.send.mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = reject)));
  chat['text'].set('Gere a ata');
  const sent = chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  stage.set('requisitos');
  fail(new Error('caiu'));
  await sent;
  expect(chat['failure']()).toBeNull();
  expect(workflow.send).toHaveBeenCalledTimes(1);
});

it('sair da etapa durante o envio não troca a skill da repetição', async () => {
  const { chat, workflow, stage } = setup();
  await ready(chat);
  let answer!: (thread: ThreadView) => void;
  workflow.send.mockReturnValueOnce(new Promise<ThreadView>((resolve) => (answer = resolve)));
  chat['text'].set('/pendencias');
  const sent = chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  stage.set('requisitos');
  chat['destination']();
  const asked = said('9', 'voce', 'Rode a skill pendencias.', 'r9');
  answer(view([asked], { activeRun: running }));
  await sent;
  stage.set('ata');
  chat['thread'].set(view([asked, said('10', 'erro', 'caiu', 'r9')]));
  await chat['retryRun']();
  expect(workflow.send).toHaveBeenLastCalledWith(expect.objectContaining({ skill: 'pendencias' }));
});

it('recarregar a conversa resolve o envio sem resposta: o próximo igual é um pedido novo', async () => {
  const { chat, workflow } = setup();
  await ready(chat);
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  workflow.thread.mockRejectedValueOnce(new Error('caiu'));
  chat['text'].set('Continue');
  await chat['send']();
  workflow.thread.mockResolvedValue(view([said('5', 'voce', 'Continue'), said('6', 'agente', 'Feito.')]));
  await chat['reload']('A', 'ata');
  // Já chegou: o texto sai do campo, para um segundo clique não mandar de novo.
  expect(chat['text']()).toBe('');
  chat['text'].set('Continue');
  await chat['send']();
  expect(workflow.send).toHaveBeenCalledTimes(2);
});

it('mesmo texto com outra skill é outro pedido', async () => {
  const { chat, workflow } = setup();
  await ready(chat);
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  workflow.thread.mockRejectedValueOnce(new Error('caiu'));
  chat['text'].set('Confira tudo');
  await chat['send']();
  workflow.thread.mockResolvedValue(view([said('5', 'voce', 'Confira tudo'), said('6', 'agente', 'Feito.')]));
  chat['pickSkill']('pendencias');
  await chat['send']();
  expect(workflow.send).toHaveBeenLastCalledWith(expect.objectContaining({ skill: 'pendencias' }));
});

it('apagar o texto que não foi enviado devolve o botão da execução que falhou', async () => {
  const { chat, workflow } = setup(failed());
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  chat['text'].set('Outro pedido');
  await chat['send']();
  expect(chat['failure']()).not.toBeNull();
  chat['text'].set('');
  expect(chat['failure']()).toBeNull();
  expect(chat['retryable']()?.id).toBe('2');
});

it.each([
  ['a anterior ainda roda', running, 1],
  ['o novo envio também falha', null, 2],
])('pedido com outra skill que não saiu continua no campo: %s', async (_case, activeRun, sends) => {
  const { chat, workflow } = setup();
  await ready(chat);
  workflow.send.mockRejectedValue(new Error('caiu'));
  workflow.thread.mockRejectedValueOnce(new Error('caiu'));
  chat['text'].set('Confira tudo');
  await chat['send']();
  workflow.thread.mockResolvedValue(view([said('5', 'voce', 'Confira tudo')], { activeRun }));
  chat['pickSkill']('pendencias');
  await chat['send']();
  expect(workflow.send).toHaveBeenCalledTimes(sends);
  expect(chat['text']()).toBe('Confira tudo');
  expect(chat['failure']() === null).toBe(activeRun !== null);
});

it('não repete a execução antiga se a conversa andou sem a tela saber', async () => {
  const { chat, workflow } = setup(failed());
  await ready(chat);
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  workflow.thread.mockRejectedValueOnce(new Error('caiu'));
  chat['text'].set('Outro pedido');
  await chat['send']();
  chat['text'].set('');
  workflow.thread.mockResolvedValue(view([...failed().messages, said('5', 'voce', 'Outro pedido'), said('6', 'agente', 'Feito.')]));
  await chat['retryRun']();
  expect(workflow.send).toHaveBeenCalledTimes(1);
  expect(chat['thread']()?.messages.at(-1)?.text).toBe('Feito.');
});

it('avisa o painel fechado: nada a dizer, pedido rodando e pedido que falhou', () => {
  const { chat } = setup();
  expect(chat['activity']()).toMatchObject({ run: null, error: null });
  chat['thread'].set(view([said('1', 'voce', 'Gere a ata')], { activeRun: { ...running!, provider: 'claude' } }));
  expect(chat['activity']()).toMatchObject({ run: { id: 'r2' }, error: null });
  chat['thread'].set(failed());
  expect(chat['activity']()).toMatchObject({ run: null, error: 'O Claude não terminou o pedido', retry: true });
});

it('avisa o painel fechado de um envio que não saiu', async () => {
  const { chat, workflow } = setup();
  workflow.send.mockRejectedValueOnce(new Error('sem conexão'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  expect(chat['activity']()).toMatchObject({ error: 'Não deu para enviar o pedido', retry: false });
});

it.each([
  ['', 'Gere a ata da última reunião'],
  ['um pedido pela metade', 'um pedido pela metade'],
])('o "Gerar" da etapa vazia não apaga o rascunho: campo com "%s"', (draft, expected) => {
  const { chat } = setup();
  chat['text'].set(draft);
  chat.startStage();
  expect(chat['text']()).toBe(expected);
});

it('enviar a revisão manda só ela e devolve o rascunho ao campo', async () => {
  const { chat, workflow } = setup();
  chat['text'].set('RASCUNHO');
  await chat.sendReview('revisão do bloco');
  expect(workflow.send.mock.calls.map(([input]) => input.text)).toEqual(['revisão do bloco']);
  expect(chat['text']()).toBe('RASCUNHO');
  expect(chat['kept']()).toBe('');
});

it('a revisão que não sai fica no campo, e o rascunho volta quando ela sair', async () => {
  const { chat, workflow } = setup();
  workflow.send.mockRejectedValueOnce(new Error('sem conexão'));
  chat['text'].set('RASCUNHO');
  await chat.sendReview('revisão do bloco');
  expect(chat['text']()).toBe('revisão do bloco');
  expect(chat['kept']()).toBe('RASCUNHO');
  await retry(chat);
  expect(workflow.send.mock.lastCall![0].text).toBe('revisão do bloco');
  expect(chat['text']()).toBe('RASCUNHO');
});

it('recusado o aviso de envio, a revisão e o rascunho continuam ao alcance', async () => {
  const { chat, workflow, status } = setup();
  Object.assign(status, { consentAcceptedAt: null });
  chat['text'].set('RASCUNHO');
  await chat.sendReview('revisão do bloco');
  chat['consentFor'].set(null);
  chat['bringBack']();
  expect(chat['text']()).toBe('revisão do bloco\n\nRASCUNHO');
  expect(chat['kept']()).toBe('');
  expect(workflow.send).not.toHaveBeenCalled();
});

it('com o agente trabalhando, um pedido com barra fica no começo do campo e o rascunho espera', async () => {
  const { chat } = setup(view([], { activeRun: running }));
  chat['text'].set('RASCUNHO');
  await chat.sendReview('/cobertura Procure o RF-01');
  expect(chat['text']()).toBe('/cobertura Procure o RF-01');
  expect(chat['kept']()).toBe('RASCUNHO');
});

it('com o agente trabalhando, cada revisão entra embaixo do que já estava no campo', async () => {
  const { chat, workflow } = setup(view([], { activeRun: running }));
  chat['text'].set('RASCUNHO');
  await chat.sendReview('primeira');
  await chat.sendReview('segunda');
  expect(chat['text']()).toBe('RASCUNHO\n\nprimeira\n\nsegunda');
  expect(workflow.send).not.toHaveBeenCalled();
});

const enter = (isComposing = false, repeat = false) => Object.assign(new Event('keydown'), { isComposing, repeat, preventDefault: vi.fn() });

it('Enter envia; o Enter que fecha um acento ou ideograma e a tecla presa não', async () => {
  const { chat, workflow } = setup();
  chat['text'].set('Gere a ata');
  const composing = enter(true);
  chat['sendByKey'](composing);
  expect(composing.preventDefault).not.toHaveBeenCalled();
  const held = enter(false, true);
  chat['sendByKey'](held);
  expect(held.preventDefault).toHaveBeenCalled();
  await Promise.resolve();
  expect(chat['sending']()).toBe(false);
  const event = enter();
  chat['sendByKey'](event);
  chat['sendByKey'](enter());
  await vi.waitFor(() => expect(chat['text']()).toBe(''));
  expect(event.preventDefault).toHaveBeenCalled();
  expect(workflow.send).toHaveBeenCalledTimes(1);
});

it('etapa anterior aprovada: espera a conversa carregar e envia o pedido desta', async () => {
  const { chat, workflow } = setup();
  chat['thread'].set(null);
  let loaded = () => {};
  chat['loading'] = new Promise<void>((resolve) => { loaded = () => (chat['thread'].set(view()), resolve()); });
  const generating = chat.generate(false);
  await Promise.resolve();
  expect(workflow.send).not.toHaveBeenCalled();
  loaded();
  await generating;
  expect(workflow.send).toHaveBeenCalledWith(expect.objectContaining({ stage: 'ata', text: 'Gere a ata da última reunião' }));
});

it('a etapa que já tem documento recebe um pedido de atualização', async () => {
  const { chat, workflow } = setup();
  await chat.generate(true);
  expect(workflow.send).toHaveBeenCalledWith(expect.objectContaining({ text: 'Atualize a ata com o que mudou nas reuniões' }));
});

it('não começa sozinha se a pessoa saiu da etapa ou se já há execução', async () => {
  const left = setup();
  const generating = left.chat.generate(false);
  left.stage.set('requisitos');
  await generating;
  expect(left.workflow.send).not.toHaveBeenCalled();

  const busy = setup(view([], { activeRun: running }));
  await busy.chat.generate(false);
  expect(busy.workflow.send).not.toHaveBeenCalled();
  expect(busy.chat['text']()).toBe('');
});

it('sem conseguir carregar a conversa, o pedido fica escrito e nada é enviado', async () => {
  const { chat, workflow } = setup();
  chat['thread'].set(null);
  chat['text'].set('RASCUNHO');
  await chat.generate(false);
  expect(workflow.send).not.toHaveBeenCalled();
  expect(chat['text']()).toBe('Gere a ata da última reunião');
  expect(chat['kept']()).toBe('RASCUNHO');
});

it('sem o aviso do provedor aceito, começar sozinha para no aviso', async () => {
  const { chat, workflow, status } = setup();
  status.consentAcceptedAt = '';
  await chat.generate(false);
  expect(workflow.send).not.toHaveBeenCalled();
  expect(chat['consentFor']()).not.toBeNull();
});

it('trocar de etapa ou de projeto guarda o rascunho de cada uma, sem levar para a outra', () => {
  const { chat, stage, projectId } = setup();
  chat['text'].set('sobre a ata');
  stage.set('requisitos');
  expect(chat['text']()).toBe('');
  chat['text'].set('sobre os requisitos');
  projectId.set('B');
  expect(chat['text']()).toBe('');
  projectId.set('A');
  expect(chat['text']()).toBe('sobre os requisitos');
  stage.set('ata');
  expect(chat['text']()).toBe('sobre a ata');
});

it('começar sozinha não apaga o rascunho que a etapa já tinha', async () => {
  const { chat, workflow } = setup();
  chat['text'].set('RASCUNHO');
  await chat.generate(false);
  expect(workflow.send).toHaveBeenCalledTimes(1);
  expect([chat['text'](), chat['kept']()]).toEqual(['RASCUNHO', '']);
});

it('o pedido que saiu com a pessoa em outra etapa não volta para o campo, e o rascunho volta', async () => {
  const { chat, workflow, stage } = setup();
  let answer!: (thread: ThreadView) => void;
  workflow.send.mockReturnValueOnce(new Promise<ThreadView>((resolve) => (answer = resolve)));
  chat['text'].set('RASCUNHO');
  const sent = chat.sendReview('revisão do bloco');
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  stage.set('requisitos');
  answer(view([], { activeRun: running }));
  await sent;
  expect(chat['text']()).toBe('');
  stage.set('ata');
  expect([chat['text'](), chat['kept']()]).toEqual(['RASCUNHO', '']);
});

it('sair e voltar com o envio a caminho não deixa enviar o mesmo texto de novo', async () => {
  const { chat, workflow, stage } = setup();
  let answer!: (thread: ThreadView) => void;
  workflow.send.mockReturnValueOnce(new Promise<ThreadView>((resolve) => (answer = resolve)));
  chat['text'].set('Gere a ata');
  const sent = chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  stage.set('requisitos');
  expect([chat['text'](), chat['sending']()]).toEqual(['', false]);
  stage.set('ata');
  expect([chat['text'](), chat['sending']()]).toEqual(['Gere a ata', true]);
  await chat['send']();
  expect(workflow.send).toHaveBeenCalledTimes(1);
  answer(view([], { activeRun: running }));
  await sent;
  expect([chat['text'](), chat['sending']()]).toEqual(['', false]);
});

it('resposta perdida em duas etapas: ao voltar, o pedido que já chegou sai do campo de cada uma', async () => {
  const { chat, workflow, stage } = setup();
  await ready(chat);
  const arrived = (at: StageId, text: string) => view([said('5', 'voce', text)], { stage: at });
  workflow.send.mockRejectedValue(new Error('caiu'));
  workflow.thread.mockRejectedValueOnce(new Error('caiu')).mockRejectedValueOnce(new Error('caiu'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  stage.set('requisitos');
  chat['thread'].set(view([], { stage: 'requisitos' }));
  chat['text'].set('Gere os requisitos');
  await chat['send']();
  stage.set('ata');
  workflow.thread.mockResolvedValueOnce(arrived('ata', 'Gere a ata'));
  await chat['reload']('A', 'ata');
  expect(chat['text']()).toBe('');
  stage.set('requisitos');
  workflow.thread.mockResolvedValueOnce(arrived('requisitos', 'Gere os requisitos'));
  await chat['reload']('A', 'requisitos');
  expect(chat['text']()).toBe('');
});

it('resposta perdida com a pessoa em outra etapa: ao voltar, o pedido entregue não fica no campo', async () => {
  const { chat, workflow, stage } = setup();
  let fail!: (error: Error) => void;
  workflow.send.mockReturnValueOnce(new Promise<ThreadView>((_resolve, reject) => (fail = reject)));
  workflow.thread.mockResolvedValue(view([said('5', 'voce', 'Gere a ata')]));
  chat['text'].set('Gere a ata');
  const sent = chat['send']();
  await vi.waitFor(() => expect(workflow.send).toHaveBeenCalled());
  stage.set('requisitos');
  chat['text'].set('outro rascunho');
  fail(new Error('caiu'));
  await sent;
  expect(chat['text']()).toBe('outro rascunho');
  stage.set('ata');
  await chat['reload']('A', 'ata');
  expect([chat['text'](), chat['sending']()]).toEqual(['', false]);
  expect(workflow.send).toHaveBeenCalledTimes(1);
});

it('pedido automático recusado no aviso não vira rascunho quando a etapa começa de novo', async () => {
  const { chat, workflow, status } = setup();
  status.consentAcceptedAt = '';
  chat['text'].set('RASCUNHO');
  await chat.generate(false);
  chat['consentFor'].set(null);
  expect([chat['text'](), chat['kept']()]).toEqual(['Gere a ata da última reunião', 'RASCUNHO']);
  // Desta vez a etapa já tem documento, então o pedido automático é outro.
  await chat.generate(true);
  await chat['accept']();
  expect(workflow.send).toHaveBeenCalledTimes(1);
  expect(workflow.send).toHaveBeenCalledWith(expect.objectContaining({ text: 'Atualize a ata com o que mudou nas reuniões' }));
  expect([chat['text'](), chat['kept']()]).toEqual(['RASCUNHO', '']);
});

it('sair e voltar durante o aceite: espera a conversa carregar, e a resposta perdida não repete o pedido', async () => {
  const { chat, workflow, stage, status } = setup();
  await ready(chat);
  status.consentAcceptedAt = '';
  chat['text'].set('Gere a ata');
  await chat['send']();
  let accepted!: () => void;
  workflow.acceptConsent.mockReturnValueOnce(
    new Promise((resolve) => (accepted = () => resolve([{ ...status, consentAcceptedAt: '2026-12-30' }]))),
  );
  const sent = chat['accept']();
  stage.set('requisitos');
  stage.set('ata');
  chat['thread'].set(null);
  let loaded!: () => void;
  chat['loading'] = new Promise<void>((resolve) => (loaded = () => (chat['thread'].set(view()), resolve())));
  accepted();
  await new Promise((resolve) => setTimeout(resolve));
  expect(workflow.send).not.toHaveBeenCalled();
  workflow.send.mockRejectedValueOnce(new Error('resposta perdida'));
  workflow.thread.mockResolvedValue(view([said('5', 'voce', 'Gere a ata')], { activeRun: running }));
  loaded();
  await sent;
  expect(chat['text']()).toBe('');
  expect(workflow.send).toHaveBeenCalledTimes(1);
});

it('a recarga que reconhece o pedido enquanto a repetição espera não deixa ele sair de novo', async () => {
  const { chat, workflow } = setup();
  await ready(chat);
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  workflow.thread.mockRejectedValueOnce(new Error('caiu'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  // A execução já terminou: sem execução ativa, nada além da conferência segura o segundo envio.
  const done = view([said('5', 'voce', 'Gere a ata'), said('6', 'agente', 'Feito.')]);
  let answer!: (thread: ThreadView) => void;
  workflow.thread.mockReturnValueOnce(new Promise<ThreadView>((resolve) => (answer = resolve)));
  workflow.thread.mockResolvedValue(done);
  chat['loading'] = chat['reload']('A', 'ata');
  const again = chat['send']();
  answer(done);
  await again;
  expect(workflow.send).toHaveBeenCalledTimes(1);
  expect(chat['text']()).toBe('');
});

it('a recarga reconhece o pedido antigo enquanto um diferente espera: o novo sai uma vez', async () => {
  const { chat, workflow } = setup();
  await ready(chat);
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  workflow.thread.mockRejectedValueOnce(new Error('caiu'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  workflow.thread.mockResolvedValue(view([said('5', 'voce', 'Gere a ata'), said('6', 'agente', 'Feito.')]));
  chat['loading'] = chat['reload']('A', 'ata');
  chat['text'].set('Resuma a ata');
  await chat['send']();
  expect(workflow.send).toHaveBeenCalledTimes(2);
  expect(workflow.send).toHaveBeenLastCalledWith(expect.objectContaining({ text: 'Resuma a ata' }));
});

it('a recarga sem o pedido antigo enquanto a repetição espera: ele sai de novo, uma vez', async () => {
  const { chat, workflow } = setup();
  await ready(chat);
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  workflow.thread.mockRejectedValueOnce(new Error('caiu'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  workflow.thread.mockResolvedValue(view([]));
  chat['loading'] = chat['reload']('A', 'ata');
  await chat['send']();
  expect(workflow.send).toHaveBeenCalledTimes(2);
});

it('a conversa já mostra o pedido: a resposta perdida não vira erro, mesmo sem conseguir reler', async () => {
  const { chat, workflow } = setup();
  workflow.send.mockImplementationOnce(async () => {
    // O evento da execução chegou antes e a tela releu a conversa.
    chat['thread'].set(view([said('5', 'voce', 'Gere a ata')], { activeRun: running }));
    throw new Error('resposta perdida');
  });
  workflow.thread.mockRejectedValue(new Error('caiu'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  expect(chat['failure']()).toBeNull();
  expect(chat['text']()).toBe('');
});

it('a releitura que acha o pedido tira o erro, mesmo com outro texto no campo', async () => {
  const { chat, workflow } = setup();
  let read!: (thread: ThreadView) => void;
  let lose!: (error: Error) => void;
  workflow.send.mockRejectedValueOnce(new Error('resposta perdida'));
  workflow.thread.mockReturnValueOnce(new Promise((_resolve, reject) => (lose = reject))).mockReturnValueOnce(new Promise((resolve) => (read = resolve)));
  chat['text'].set('Gere a ata');
  const sent = chat['send']();
  await vi.waitFor(() => expect(workflow.thread).toHaveBeenCalledTimes(1));
  // O evento pede a releitura antes de o erro aparecer, e ela termina depois dele.
  const reread = chat['reload']('A', 'ata');
  lose(new Error('caiu'));
  await sent;
  expect(chat['failure']()?.detail).toBe('resposta perdida');
  chat['text'].set('Próximo pedido');
  read(view([said('5', 'voce', 'Gere a ata')], { activeRun: running }));
  await reread;
  expect(chat['failure']()).toBeNull();
  expect(chat['text']()).toBe('Próximo pedido');
});

it('sem a conversa carregada, lê antes de enviar: a resposta perdida não vira erro nem pedido em dobro', async () => {
  const { chat, workflow } = setup();
  chat['thread'].set(null);
  workflow.send.mockImplementationOnce(async () => {
    workflow.thread.mockResolvedValue(view([said('5', 'voce', 'Gere a ata')], { activeRun: running }));
    throw new Error('resposta perdida');
  });
  chat['text'].set('Gere a ata');
  await chat['send']();
  expect(chat['failure']()).toBeNull();
  expect(chat['text']()).toBe('');
  expect(workflow.send).toHaveBeenCalledTimes(1);
});

it('sem a conversa carregada e com uma execução em curso, mostra a execução e não envia', async () => {
  const { chat, workflow } = setup();
  chat['thread'].set(null);
  workflow.thread.mockResolvedValue(view([said('5', 'voce', 'Outro')], { activeRun: running }));
  chat['text'].set('Gere a ata');
  await chat['send']();
  expect(workflow.send).not.toHaveBeenCalled();
  expect(chat['thread']()?.activeRun?.id).toBe('r2');
  expect(chat['text']()).toBe('Gere a ata');
});

it('enviar volta a acompanhar o fim da conversa', async () => {
  const { chat, workflow } = setup();
  const reveal = vi.spyOn(chat, 'reveal');
  workflow.send.mockRejectedValueOnce(new Error('caiu'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  expect(reveal).toHaveBeenCalledTimes(1);
});

it('longe do fim, o botão diz o que chegou desde que a pessoa subiu', () => {
  const { chat } = setup(view([said('1', 'voce', 'Gere a ata'), said('2', 'agente', 'Feito.')]));
  const label = () => chat['endLabel']();
  expect(label()).toBe('Ir para o fim');
  chat['end'].following.set(false);
  expect(label()).toBe('Ir para o fim');
  chat['thread'].update((t) => ({ ...t!, messages: [...t!.messages, said('3', 'agente', 'Mais.')] }));
  expect(label()).toBe('Ver resposta nova');
  chat['thread'].update((t) => ({ ...t!, messages: [...t!.messages, said('4', 'erro', 'Caiu.')] }));
  expect(label()).toBe('Ver o erro');
  chat['end'].following.set(true);
  expect(label()).toBe('Ir para o fim');
});

it('sem a conversa carregada, um pedido antigo igual não esconde a falha de verdade', async () => {
  const { chat, workflow } = setup();
  chat['thread'].set(null);
  workflow.thread.mockResolvedValue(view([said('5', 'voce', 'Gere a ata'), said('6', 'agente', 'Feito.')]));
  workflow.send.mockRejectedValueOnce(new Error('sem conexão'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  expect(chat['failure']()?.detail).toBe('sem conexão');
  expect(chat['text']()).toBe('Gere a ata');
});

it('com tudo fora do ar, não envia, mostra o erro, guarda o texto e deixa tentar de novo', async () => {
  const { chat, workflow } = setup();
  chat['thread'].set(null);
  workflow.thread.mockRejectedValue(new Error('caiu'));
  chat['text'].set('Gere a ata');
  await chat['send']();
  expect(chat['failure']()?.detail).toBe('caiu');
  expect(chat['text']()).toBe('Gere a ata');
  expect(chat['sending']()).toBe(false);
  await retry(chat);
  expect(workflow.send).not.toHaveBeenCalled();
  workflow.thread.mockResolvedValue(view());
  await retry(chat);
  expect(workflow.send).toHaveBeenCalledTimes(1);
  expect(chat['failure']()).toBeNull();
});
