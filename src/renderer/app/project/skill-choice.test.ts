/// <reference lib="dom" />
import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import type { Watch } from '@angular/core/primitives/signals';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ProjectSummary, StageId } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Appearance } from '../core/appearance';
import { ChatDrafts } from '../core/chat-drafts';
import { Confirm } from '../core/confirm';
import { Models } from '../core/models';
import { Workspace } from '../core/workspace';
import { MeetingNav } from '../meetings/meeting-nav';
import { Recorder } from '../meetings/recorder';
import { ProjectView } from './project-view';
import { StageChat } from './stage-chat';

// Os efeitos rodam de verdade, com a mesma regra de dependências, mas quando o teste manda (`settle`).
const pending = vi.hoisted(() => new Set<{ run(): void }>());
vi.mock('@angular/core', async (original) => {
  const signals = await import('@angular/core/primitives/signals');
  return {
    ...await original<typeof import('@angular/core')>(),
    afterEveryRender: () => undefined,
    effect: (run: () => void) => {
      const watch: Watch = signals.createWatch(() => run(), (dirty) => pending.add(dirty), true);
      watch.notify();
    },
  };
});

async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    const due = [...pending];
    pending.clear();
    due.forEach((watch) => watch.run());
    await Promise.resolve();
  }
}

beforeEach(() => {
  pending.clear();
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterEach(() => void vi.unstubAllGlobals());

const summary = (id: string) => ({ id, name: id, archived: false, stages: [] }) as unknown as ProjectSummary;

async function setup(stageId: StageId) {
  const linked: Record<string, boolean | Promise<boolean>> = { A: true, B: false };
  const state = vi.fn(async (id: string) => ({ linked: await linked[id] }));
  const skills = ['eco', 'requisitos', 'arquiteto', 'estado-atual'].map((name) => ({ name }));
  const api = {
    code: { state },
    projects: { list: async () => [summary('A'), summary('B')], documents: async () => [] },
    workflow: { skills: async () => skills, getSettings: async () => null, onEvent: () => () => {}, providers: async () => [] },
  };
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: api },
    { provide: ChatDrafts },
    { provide: Workspace },
    { provide: Models, useValue: { choice: () => ({}) } },
    { provide: Recorder, useValue: { state: signal('ocioso') } },
    { provide: MeetingNav, useValue: { reading: signal(null) } },
    { provide: ElementRef, useValue: { nativeElement: {} } },
    { provide: Appearance, useValue: {} },
    { provide: Confirm, useValue: {} },
  ] });
  const ws = injector.get(Workspace);
  ws.projects.set([summary('A'), summary('B')]);
  ws.view.set({ kind: 'projeto', id: 'A', stage: stageId });
  const view = runInInjectionContext(injector, () => new ProjectView());
  const chat = runInInjectionContext(injector, () => new StageChat());
  const projectId = signal('A');
  const stage = signal<StageId>(stageId);
  const box = signal({ nativeElement: { addEventListener: () => {} } });
  Object.assign(chat, { projectId, stage, codeLinked: view['codeLinked'], scroller: box, coluna: box });
  await settle();
  const open = async (id: string, next: StageId) => {
    ws.view.set({ kind: 'projeto', id, stage: next });
    projectId.set(id);
    stage.set(next);
    await settle();
  };
  const reread = async () => {
    ws.projects.set([summary('A'), summary('B')]);
    await settle();
  };
  const close = async () => {
    view['codeClosed'](projectId());
    await settle();
  };
  return { view, chat, linked, state, open, reread, close };
}

it.each([
  ['arquitetura', 'estado-atual'],
  ['requisitos', 'eco'],
] as const)('reler o projeto não troca a skill escolhida em %s', async (stage, name) => {
  const { chat, view, state, reread } = await setup(stage);
  chat['pickSkill'](name);
  await reread();
  expect(chat['skill']()).toBe(name);
  expect(view['codeLinked']()).toBe(true);
  expect(state).toHaveBeenCalledTimes(1);
});

it('ligar ou desligar o repositório só troca a skill que deixou de existir', async () => {
  const { chat, linked, close } = await setup('arquitetura');
  chat['pickSkill']('eco');
  linked['A'] = false;
  await close();
  expect(chat['skill']()).toBe('eco');
  linked['A'] = true;
  await close();
  expect(chat['skill']()).toBe('eco');
  chat['pickSkill']('estado-atual');
  linked['A'] = false;
  await close();
  expect(chat['skill']()).toBe('arquiteto');
});

it('trocar de etapa ou de projeto volta à skill padrão', async () => {
  const { chat, open } = await setup('requisitos');
  chat['pickSkill']('eco');
  await open('B', 'requisitos');
  expect(chat['skill']()).toBe('requisitos');
  chat['pickSkill']('eco');
  await open('B', 'arquitetura');
  expect(chat['skill']()).toBe('arquiteto');
});

it('a resposta atrasada sobre o repositório de outro projeto não vale', async () => {
  const { view, linked, open } = await setup('arquitetura');
  let answer!: (value: boolean) => void;
  await open('B', 'arquitetura');
  linked['A'] = new Promise<boolean>((resolve) => (answer = resolve));
  await open('A', 'arquitetura');
  await open('B', 'arquitetura');
  answer(true);
  await settle();
  expect(view['codeLinked']()).toBe(false);
});
