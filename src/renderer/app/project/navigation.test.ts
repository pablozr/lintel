/// <reference lib="dom" />
import '@angular/compiler';
import { effect, ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { expect, it, vi } from 'vitest';
import type { RunEvent, StageId, StageVersion } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Appearance } from '../core/appearance';
import { ChatDrafts } from '../core/chat-drafts';
import { Models } from '../core/models';
import { Workspace } from '../core/workspace';
import { MeetingNav } from '../meetings/meeting-nav';
import { Recorder } from '../meetings/recorder';
import { ArtifactPanel } from './artifact-panel';
import { StageChat } from './stage-chat';

// Estes testes acionam os comandos sem montar a janela ou os efeitos que leem o DOM.
vi.mock('@angular/core', async (original) => ({ ...await original<typeof import('@angular/core')>(), effect: vi.fn() }));

function delayed<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

let emit: (event: RunEvent) => void;

function setup() {
  const projectId = signal('A');
  const stage = signal<StageId>('ata');
  const status = { id: 'claude', consentAcceptedAt: '2026-12-25' };
  const providers = delayed<typeof status[]>();
  const accepted = delayed<typeof status[]>();
  const result = delayed<unknown>();
  const send = vi.fn(() => result.promise);
  const thread = vi.fn(async (): Promise<unknown> => ({ messages: [], activeRun: null }));
  const workflow = {
    thread,
    skills: async () => [], getSettings: async () => null,
    onEvent: (listener: (event: RunEvent) => void) => ((emit = listener), () => {}),
    providers: () => providers.promise, acceptConsent: () => accepted.promise, send,
  };
  const projects = { restore: () => result.promise, documents: async () => [{ path: 'ata.md' }] };
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { workflow, projects } },
    { provide: ChatDrafts },
    { provide: Workspace, useValue: { run: (action: () => Promise<void>) => action().then(() => true), refresh: vi.fn(), writing: signal(null) } },
    { provide: Models, useValue: { choice: () => ({}) } },
    ...[Appearance, Recorder, MeetingNav, ElementRef].map((provide) => ({ provide, useValue: {} })),
  ] });
  const effects = vi.mocked(effect).mock.calls.length;
  const chat = runInInjectionContext(injector, () => new StageChat());
  // O 1º efeito do chat é o da troca de projeto ou etapa, que o teste roda à mão.
  const switched = vi.mocked(effect).mock.calls[effects]![0] as unknown as () => void;
  Object.assign(chat, { projectId, stage, scroller: signal({ nativeElement: {} }) });
  const panel = runInInjectionContext(injector, () => new ArtifactPanel());
  Object.assign(panel, { projectId, viewed: stage });
  chat['text'].set('Dados de A');
  return { projectId, stage, chat, panel, send, providers, accepted, status, result, thread, switched, injector: injector as Injector & { destroy(): void } };
}

it('não envia para outro projeto enquanto os provedores carregam', async () => {
  const { chat, projectId, providers, status, send } = setup();
  const pending = chat['send']();
  projectId.set('B');
  providers.resolve([status]);
  await pending;
  expect(send).not.toHaveBeenCalled();
  expect(chat['text']()).toBe('');
});

it('não envia em outra etapa depois de aceitar o aviso', async () => {
  const { chat, stage, providers, accepted, status, send } = setup();
  providers.resolve([{ ...status, consentAcceptedAt: '' }]);
  await chat['send']();
  expect(chat['consentFor']()?.status.id).toBe('claude');
  const pending = chat['accept']();
  stage.set('requisitos');
  accepted.resolve([status]);
  await pending;
  expect(send).not.toHaveBeenCalled();
});

it('uma resposta atrasada não substitui a outra conversa ou o texto novo', async () => {
  const { chat, stage, providers, status, send, result } = setup();
  providers.resolve([status]);
  const pending = chat['send']();
  await vi.waitFor(() => expect(send).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'A', stage: 'ata', text: 'Dados de A' })));
  stage.set('requisitos');
  // O efeito da troca, que não roda aqui, tira a conversa anterior da tela.
  chat['thread'].set(null);
  chat['text'].set('Nova pergunta');
  result.resolve({ messages: [], activeRun: null });
  await pending;
  expect(chat['thread']()).toBeNull();
  expect(chat['text']()).toBe('Nova pergunta');
});

it('consultar outra etapa preserva a revisão sem enviá-la', () => {
  const { panel, stage } = setup();
  const sent = vi.fn();
  panel.reviewed.subscribe(sent);
  panel['setReview']([{ path: 'ata.md', block: 0, excerpt: 'A', note: 'Corrigir' }]);
  stage.set('requisitos');
  panel['sendReview']();
  expect(sent).not.toHaveBeenCalled();
  stage.set('ata');
  panel['sendReview']();
  expect(sent).toHaveBeenCalledWith(expect.stringContaining('Corrigir'));
});

it('não mostra a versão restaurada no painel de outra etapa', async () => {
  const { panel, stage, result } = setup();
  const pending = panel.restore({ hash: 'antiga' } as StageVersion);
  stage.set('requisitos');
  result.resolve([{ hash: 'restaurada' }]);
  await pending;
  expect(panel['docs']()).toEqual([]);
  expect(panel.versions()).toEqual([]);
});

it('resolve links com os documentos da etapa atual, inclusive depois de recarregar', () => {
  const { panel, stage } = setup();
  const readme = { path: 'README.md', content: '# Índice' };
  const adr = { path: 'adr/0001-x.md', content: '# Decisão' };
  stage.set('roadmap');
  panel['docs'].set([readme, adr]);
  const resolve = panel['resolve'];
  expect(resolve('../adr/0001-x.md')).toBe(adr.path);
  panel['selected'].set(adr.path);
  expect(resolve('../roadmap/README.md')).toBe(readme.path);
  panel['docs'].set([readme]);
  expect(resolve('../adr/0001-x.md')).toBeNull();
  panel['docs'].set([readme, adr]);
  panel['selected'].set(null);
  stage.set('ata');
  expect(resolve('../adr/0001-x.md')).toBeNull();
  expect(resolve('adr/0001-x.md')).toBe(adr.path);
});

it('junta os fragmentos da resposta sem perder a ordem nem o último pedaço antes da ferramenta', () => {
  vi.useFakeTimers();
  const { chat } = setup();
  const send = (event: RunEvent['event']) => emit({ runId: 'r', projectId: 'A', stage: 'ata', event });
  send({ type: 'pensamento', text: 'penso' });
  send({ type: 'texto', text: 'um ' });
  send({ type: 'texto', text: 'dois' });
  expect(chat['draft']()).toMatchObject({ thinking: 'penso', text: '' });
  send({ type: 'arquivo-alterado', path: 'ata.md' });
  expect(chat['draft']()).toMatchObject({ text: 'um dois', files: ['ata.md'], last: 'texto' });
  expect(chat['draft']()?.thoughtUntil).not.toBeNull();
  vi.useRealTimers();
});

type StreamEvent = RunEvent['event'];
const say = (runId: string, event: StreamEvent, stage: StageId = 'ata', projectId = 'A') => emit({ runId, projectId, stage, event });

it.each(['pronto', 'erro', 'cancelado'] as const)('no fim (%s), o texto que esperava aparece antes de a conversa gravada chegar', async (state) => {
  vi.useFakeTimers();
  try {
    const { chat, thread } = setup();
    const saved = delayed<unknown>();
    thread.mockReturnValue(saved.promise);
    say('r1', { type: 'texto', text: 'um ' });
    say('r1', { type: 'texto', text: 'dois' });
    say('r1', { type: 'estado', state } as StreamEvent);
    expect(chat['draft']()?.text).toBe('um dois');
    saved.resolve({ messages: [{ id: 'm' }], activeRun: null });
    await vi.advanceTimersByTimeAsync(500);
    // Nada atrasado ressuscita o rascunho depois da conversa gravada.
    expect(chat['draft']()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

it('duas execuções seguidas não misturam o texto de uma na outra', async () => {
  vi.useFakeTimers();
  try {
    const { chat, thread } = setup();
    thread.mockResolvedValue({ messages: [], activeRun: { id: 'r2', state: 'rodando' } });
    say('r1', { type: 'texto', text: 'velho ' });
    say('r1', { type: 'texto', text: 'fim' });
    say('r1', { type: 'estado', state: 'pronto' } as StreamEvent);
    say('r2', { type: 'pensamento', text: 'novo' });
    say('r2', { type: 'texto', text: 'A' });
    say('r2', { type: 'texto', text: 'B' });
    await vi.advanceTimersByTimeAsync(200);
    expect(chat['draft']()).toMatchObject({ runId: 'r2', thinking: 'novo', text: 'AB' });
  } finally {
    vi.useRealTimers();
  }
});

it.each([['etapa', 'A', 'requisitos'], ['projeto', 'B', 'ata']] as const)('trocar de %s joga fora o texto que esperava', async (_what, project, next) => {
  vi.useFakeTimers();
  try {
    const { chat, projectId, stage, switched, thread } = setup();
    thread.mockResolvedValue({ messages: [], activeRun: { id: 'r2', state: 'rodando' } });
    say('r1', { type: 'texto', text: 'um ' });
    say('r1', { type: 'texto', text: 'dois' });
    projectId.set(project);
    stage.set(next);
    switched();
    say('r1', { type: 'texto', text: 'atrasado' });
    say('r2', { type: 'texto', text: 'daqui' }, next, project);
    await vi.advanceTimersByTimeAsync(200);
    expect(chat['draft']()).toMatchObject({ runId: 'r2', text: 'daqui' });
  } finally {
    vi.useRealTimers();
  }
});

it('destruir o chat com texto esperando não deixa timer nem muda a tela', async () => {
  vi.useFakeTimers();
  try {
    const { chat, injector } = setup();
    say('r1', { type: 'texto', text: 'um' });
    say('r1', { type: 'texto', text: 'dois' });
    injector.destroy();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(200);
    expect(chat['draft']()?.text).toBe('um');
  } finally {
    vi.useRealTimers();
  }
});

it('com ferramentas no meio, a tela final é igual à dos fragmentos aplicados um a um', async () => {
  vi.useFakeTimers();
  try {
    const { chat } = setup();
    let text = '';
    let thinking = '';
    const tools: string[] = [];
    for (let i = 0; i < 400; i++) {
      if (i % 37 === 36) {
        say('r', { type: 'ferramenta', tool: { name: `t${i}` } } as unknown as StreamEvent);
        tools.push(`t${i}`);
      } else if (i % 5 === 0) {
        say('r', { type: 'pensamento', text: `p${i} ` });
        thinking += `p${i} `;
      } else {
        say('r', { type: 'texto', text: `x${i} ` });
        text += `x${i} `;
      }
      await vi.advanceTimersByTimeAsync((i * 7) % 61);
    }
    await vi.advanceTimersByTimeAsync(50);
    expect(chat['draft']()).toMatchObject({ text, thinking, tools: tools.map((name) => ({ name })) });
  } finally {
    vi.useRealTimers();
  }
});

it('com a janela minimizada (timer de 1 s), o tempo do raciocínio para quando a resposta chega', async () => {
  vi.useFakeTimers({ now: 0 });
  const timeout = globalThis.setTimeout;
  vi.stubGlobal('setTimeout', (run: () => void, ms: number) => timeout(run, Math.max(ms, 1000)));
  try {
    const { chat } = setup();
    say('r', { type: 'pensamento', text: 'penso' });
    vi.setSystemTime(100);
    say('r', { type: 'texto', text: 'resposta' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(chat['draft']()?.text).toBe('resposta');
    expect(chat['draft']()?.thoughtUntil).toBeLessThanOrEqual(150);
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

function withDocument(recording: { projectId: string; state: string }) {
  const { panel, stage, injector } = setup();
  const ws = Object.assign(injector.get(Workspace), { verification: () => null, approve: vi.fn(async () => true) });
  stage.set('reunioes');
  Object.assign(panel, {
    stages: signal([{ id: 'reunioes', label: 'Reunião', status: 'esperando-voce' }]),
    nav: { reading: () => null },
    recorder: { projectId: () => recording.projectId, state: () => recording.state },
  });
  panel['docs'].set([{ path: 'a/notas.md', content: '# Notas' }]);
  return { panel, ws };
}

it('a gravação deste projeto tira a barra da Reunião; a de outro projeto, não', () => {
  expect(withDocument({ projectId: 'A', state: 'gravando' }).panel['bar']()).toBeNull();
  expect(withDocument({ projectId: 'A', state: 'parando' }).panel['bar']()).toBeNull();
  expect(withDocument({ projectId: 'B', state: 'gravando' }).panel['bar']()).not.toBeNull();
});

it('aprovar sem nome não envia', async () => {
  const { panel, ws } = withDocument({ projectId: 'A', state: 'fechado' });
  await panel['approve']('');
  await panel['approve']('   ');
  expect(ws.approve).not.toHaveBeenCalled();
});

it('trocar de etapa volta a acompanhar o fim, mesmo de quem estava lendo no alto', () => {
  const { chat, stage, switched } = setup();
  chat['end'].following.set(false);
  chat['end'].away.set(true);
  stage.set('requisitos');
  switched();
  expect(chat['end'].following()).toBe(true);
  expect(chat['end'].away()).toBe(false);
});

it('o "Gerar" da etapa sem documento sabe quem escreve nela, e só nela, até a execução acabar', () => {
  const { chat, panel, stage } = setup();
  const thread = { projectId: 'A', stage: 'ata', provider: 'claude', messages: [] };

  chat['thread'].set({ ...thread, activeRun: { id: 'r1', state: 'na-fila', provider: 'codex' } } as never);
  chat['publishRun']();
  expect(panel['writing']()).toBe('Codex');
  stage.set('requisitos');
  expect(panel['writing']()).toBeNull();
  stage.set('ata');

  chat['thread'].set({ ...thread, activeRun: null } as never);
  chat['publishRun']();
  expect(panel['writing']()).toBeNull();
});
