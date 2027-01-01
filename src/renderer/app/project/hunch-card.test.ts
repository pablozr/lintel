/// <reference lib="dom" />
import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { beforeEach, expect, it, vi } from 'vitest';
import type { HunchRound } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Workspace } from '../core/workspace';
import { HunchCard } from './hunch-card';

// Sem janela: o efeito roda quando o teste pede, e o "depois de desenhar", na hora.
let react: () => void;
vi.mock('@angular/core', async (original) => ({
  ...(await original<typeof import('@angular/core')>()),
  effect: (run: () => void) => void (react = run),
  afterNextRender: (run: () => void) => run(),
}));

const round = (runId: string, ...questions: string[]): HunchRound => ({ runId, open: questions.map((question) => ({ question, options: ['A', 'B'] })) });
const settle = () => new Promise((resolve) => setTimeout(resolve));
const stageButton = { focus: vi.fn() };

beforeEach(() => {
  stageButton.focus.mockClear();
  vi.stubGlobal('document', { activeElement: null, querySelector: () => stageButton });
});

function setup() {
  const api = {
    ask: vi.fn<(id: string) => Promise<HunchRound | null>>(async () => round('r1', 'Um?', 'Dois?')),
    answer: vi.fn(async (): Promise<HunchRound | null> => round('r1', 'Dois?')),
    skip: vi.fn(async () => undefined),
    mute: vi.fn(async () => undefined),
  };
  const inside = { now: false };
  const run = async (action: () => Promise<unknown>) => action().then(() => true, () => false);
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { hunch: api } },
    { provide: Workspace, useValue: { run } },
    { provide: ElementRef, useValue: { nativeElement: { contains: () => inside.now } } },
  ] });
  const card = runInInjectionContext(injector, () => new HunchCard());
  const projectId = signal('A');
  const runId = signal<string | null>(null);
  const drawn = { focus: vi.fn() };
  Object.assign(card, { projectId, runId, card: () => (card['current']() ? { nativeElement: drawn } : undefined) });
  const go = async (project: string, run: string | null) => {
    projectId.set(project);
    runId.set(run);
    react();
    await settle();
  };
  return { card, api, go, inside, drawn, shown: () => card['current']()?.question ?? null };
}

it('sem geração não pede nada; com ela, mostra uma pergunta por vez sem tocar no foco', async () => {
  const c = setup();
  await c.go('A', null);
  expect(c.api.ask).not.toHaveBeenCalled();
  await c.go('A', 'r1');
  expect(c.shown()).toBe('Um?');
  await c.card['answer']('A');
  expect(c.api.answer).toHaveBeenCalledWith('r1', 'Um?', 'A');
  expect(c.shown()).toBe('Dois?');
  expect([c.drawn.focus.mock.calls.length, stageButton.focus.mock.calls.length]).toEqual([0, 0]);
});

it('avisa o leitor de tela uma vez por cartão, e não a cada pergunta', async () => {
  const c = setup();
  await c.go('A', null);
  expect(c.card['notice']()).toBe('');
  await c.go('A', 'r1');
  const notice = c.card['notice']();
  expect(notice).toContain('opcional');
  await c.card['answer']('A');
  expect([c.shown(), c.card['notice']()]).toEqual(['Dois?', notice]);
  await c.card['skip']();
  expect(c.card['notice']()).toBe('');
});

it('com o foco no cartão, ele passa para a pergunta seguinte e depois para a etapa', async () => {
  const c = setup();
  await c.go('A', 'r1');
  c.inside.now = true;
  await c.card['answer'](null);
  expect(c.drawn.focus).toHaveBeenCalledOnce();
  await c.card['skip']();
  expect(c.shown()).toBeNull();
  expect(stageButton.focus).toHaveBeenCalledOnce();
});

it('a resposta atrasada de outro projeto não aparece neste', async () => {
  const c = setup();
  let late = (_: HunchRound | null): void => undefined;
  c.api.ask.mockImplementationOnce(() => new Promise((resolve) => (late = resolve)));
  await c.go('A', 'r1');
  c.api.ask.mockResolvedValueOnce(null);
  await c.go('B', 'r2');
  late(round('r1', 'Do projeto A?'));
  await settle();
  expect(c.shown()).toBeNull();
});

it('trocar de geração no meio do clique não devolve o cartão antigo', async () => {
  const c = setup();
  await c.go('A', 'r1');
  let late = (_: HunchRound | null): void => undefined;
  c.api.answer.mockImplementationOnce(() => new Promise((resolve) => (late = resolve)));
  const answering = c.card['answer']('A');
  await c.go('A', null);
  late(round('r1', 'Dois?'));
  await answering;
  expect(c.shown()).toBeNull();
});

it('falhou: some sem cobrar. Silenciar também fecha', async () => {
  const c = setup();
  c.api.ask.mockRejectedValueOnce(new Error('caiu'));
  await c.go('A', 'r1');
  expect(c.shown()).toBeNull();
  await c.go('A', 'r1');
  c.api.answer.mockRejectedValueOnce(new Error('caiu'));
  await c.card['answer']('A');
  expect(c.shown()).toBeNull();
  await c.go('A', 'r1');
  await c.card['mute']();
  expect(c.api.mute).toHaveBeenCalledWith('A');
  expect(c.shown()).toBeNull();
});
