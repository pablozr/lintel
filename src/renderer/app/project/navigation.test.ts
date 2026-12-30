/// <reference lib="dom" />
import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { expect, it, vi } from 'vitest';
import type { RunEvent, StageId, StageVersion } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Appearance } from '../core/appearance';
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
  const workflow = {
    skills: async () => [], getSettings: async () => null,
    onEvent: (listener: (event: RunEvent) => void) => ((emit = listener), () => {}),
    providers: () => providers.promise, acceptConsent: () => accepted.promise, send,
  };
  const projects = { restore: () => result.promise, documents: async () => [{ path: 'ata.md' }] };
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { workflow, projects } },
    { provide: Workspace, useValue: { run: (action: () => Promise<void>) => action(), refresh: vi.fn() } },
    { provide: Models, useValue: { choice: () => ({}) } },
    ...[Appearance, Recorder, MeetingNav, ElementRef].map((provide) => ({ provide, useValue: {} })),
  ] });
  const chat = runInInjectionContext(injector, () => new StageChat());
  Object.assign(chat, { projectId, stage });
  const panel = runInInjectionContext(injector, () => new ArtifactPanel());
  Object.assign(panel, { projectId, viewed: stage });
  panel['shown'].set('ata');
  chat['text'].set('Dados de A');
  return { projectId, stage, chat, panel, send, providers, accepted, status, result };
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
  const { panel, result } = setup();
  const pending = panel['restore']({ hash: 'antiga' } as StageVersion);
  panel['shown'].set('requisitos');
  result.resolve([{ hash: 'restaurada' }]);
  await pending;
  expect(panel['docs']()).toEqual([]);
  expect(panel['versions']()).toEqual([]);
});

it('resolve links com os documentos da etapa atual, inclusive depois de recarregar', () => {
  const { panel } = setup();
  const readme = { path: 'README.md', content: '# Índice' };
  const adr = { path: 'adr/0001-x.md', content: '# Decisão' };
  panel['shown'].set('roadmap');
  panel['docs'].set([readme, adr]);
  const resolve = panel['resolve'];
  expect(resolve('../adr/0001-x.md')).toBe(adr.path);
  panel['selected'].set(adr.path);
  expect(resolve('../roadmap/README.md')).toBe(readme.path);
  panel['docs'].set([readme]);
  expect(resolve('../adr/0001-x.md')).toBeNull();
  panel['docs'].set([readme, adr]);
  panel['selected'].set(null);
  panel['shown'].set('ata');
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
