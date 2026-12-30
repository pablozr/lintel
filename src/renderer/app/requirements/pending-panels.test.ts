/// <reference lib="dom" />
import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LINTEL_API } from '../core/api';
import { Workspace } from '../core/workspace';
import { AgendaPanel } from './agenda-panel';
import { ChangePanel } from './change-panel';
import { CoveragePanel } from './coverage-panel';

// Só os comandos: sem efeitos, e o "depois de desenhar" roda na hora.
vi.mock('@angular/core', async (original) => ({
  ...await original<typeof import('@angular/core')>(),
  effect: vi.fn(),
  afterNextRender: (run: () => void) => run(),
}));

beforeEach(() => void vi.stubGlobal('document', { activeElement: null, body: {}, getElementById: () => null }));
afterEach(() => void vi.unstubAllGlobals());

const gap = (time: string) => ({ meeting: '2026-12-10-1400', time, request: time, quote: '', speaker: 'Helena', asked: false });
const coverage = (...gaps: ReturnType<typeof gap>[]) => ({ ready: true, searched: true, gaps, dismissed: [], problems: [] });
const item = (key: string, kind: string, status = 'aberto') => ({ key, kind, status, text: key, manual: false, origin: null });

function create<T>(type: new () => T, artifacts: object): T {
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { artifacts } },
    { provide: Workspace, useValue: { run: (action: () => Promise<unknown>) => action() } },
    { provide: ElementRef, useValue: { nativeElement: { contains: () => false, querySelectorAll: () => [], querySelector: () => null } } },
  ] });
  const panel = runInInjectionContext(injector, () => new type());
  Object.assign(panel as object, { projectId: signal('A') });
  return panel;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

it('decisão que não grava deixa a fala na lista, diz o erro e tenta de novo', async () => {
  const decide = vi.fn()
    .mockRejectedValueOnce(new Error("Error invoking remote method 'x': Error: disco cheio"))
    .mockResolvedValue(coverage());
  const panel = create(CoveragePanel, { decideCoverage: decide });
  panel['view'].set(coverage(gap('00:40')));
  await panel['decide']([gap('00:40')], 'nao');
  expect(panel.pending()).toBe(1);
  expect(panel['state'].failed()?.text).toBe('Não deu para gravar a decisão. disco cheio');
  await panel['state'].failed()!.retry();
  expect(panel.pending()).toBe(0);
  expect(panel['state'].failed()).toBeNull();
});

it('clique duplo não grava duas vezes', async () => {
  const written = deferred<ReturnType<typeof coverage>>();
  const decide = vi.fn(() => written.promise);
  const panel = create(CoveragePanel, { decideCoverage: decide });
  panel['view'].set(coverage(gap('00:40')));
  const first = panel['decide']([gap('00:40')], 'nao');
  await panel['decide']([gap('00:40')], 'nao');
  written.resolve(coverage());
  await first;
  expect(decide).toHaveBeenCalledTimes(1);
});

it('leitura atrasada não desfaz a decisão já gravada', async () => {
  const read = deferred<ReturnType<typeof coverage>>();
  const panel = create(CoveragePanel, { coverage: () => read.promise, decideCoverage: async () => coverage() });
  panel['view'].set(coverage(gap('00:40')));
  const loading = panel['load']();
  await panel['decide']([gap('00:40')], 'nao');
  read.resolve(coverage(gap('00:40')));
  await loading;
  expect(panel.pending()).toBe(0);
});

it('a pauta conta só pergunta e pendência em aberto: a fala já conta na cobertura', () => {
  const panel = create(AgendaPanel, {});
  expect([panel.ready(), panel.pending()]).toEqual([false, 0]);
  panel['view'].set({ items: [item('a', 'pergunta'), item('b', 'pendencia', 'resolvido'), item('c', 'fala'), item('d', 'pendencia', 'desconhecido')] } as never);
  expect([panel.ready(), panel.pending()]).toEqual([true, 2]);
});

it('a mudança conta os requisitos por aprovar, e nada antes da primeira aprovação', () => {
  const panel = create(ChangePanel, {});
  panel['view'].set({ approved: null, items: [{}], others: [] } as never);
  expect(panel.pending()).toBe(0);
  panel['view'].set({ approved: {}, items: [{}, {}], others: [] } as never);
  expect(panel.pending()).toBe(2);
  panel['view'].set({ approved: {}, items: [], others: ['mudou o nome do projeto'] } as never);
  expect(panel.pending()).toBe(1);
});

it('gravação que falha depois de trocar de projeto não leva o erro para o outro', async () => {
  let fail!: (error: Error) => void;
  const panel = create(CoveragePanel, { decideCoverage: () => new Promise((_, reject) => (fail = reject)) });
  panel['view'].set(coverage(gap('00:40')));
  const writing = panel['decide']([gap('00:40')], 'nao');
  panel['state'].reset();
  fail(new Error('disco cheio'));
  await writing;
  expect(panel['state'].failed()).toBeNull();
});

it('gravação do projeto anterior não descarta a leitura do atual', async () => {
  const written = deferred<ReturnType<typeof coverage>>();
  const read = deferred<ReturnType<typeof coverage>>();
  const panel = create(CoveragePanel, { coverage: () => read.promise, decideCoverage: () => written.promise });
  const projectId = signal('A');
  Object.assign(panel, { projectId });
  panel['view'].set(coverage(gap('00:40')));
  const writing = panel['decide']([gap('00:40')], 'nao');
  projectId.set('B');
  panel['state'].reset();
  panel['view'].set(null);
  const loading = panel['load']();
  written.resolve(coverage());
  await writing;
  read.resolve(coverage(gap('01:05')));
  await loading;
  expect(panel.pending()).toBe(1);
});

it('"Tentar de novo" não tira item da mudança com o agente trabalhando', async () => {
  const withdraw = vi.fn().mockRejectedValue(new Error('disco cheio'));
  const panel = create(ChangePanel, { withdrawChange: withdraw });
  const locked = signal(false);
  Object.assign(panel, { locked });
  await panel['withdraw']('RF-01');
  locked.set(true);
  await panel['state'].failed()!.retry();
  expect(withdraw).toHaveBeenCalledTimes(1);
});

it('"Tentar de novo" não pede requisito fora da conversa de Requisitos', async () => {
  const decide = vi.fn().mockRejectedValue(new Error('disco cheio'));
  const panel = create(CoveragePanel, { decideCoverage: decide });
  const canAsk = signal(true);
  Object.assign(panel, { canAsk });
  panel['view'].set(coverage(gap('00:40')));
  panel['toggle'](gap('00:40'));
  await panel['create']();
  canAsk.set(false);
  await panel['state'].failed()!.retry();
  expect(decide).toHaveBeenCalledTimes(1);
});
