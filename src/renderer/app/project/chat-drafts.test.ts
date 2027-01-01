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
