/// <reference lib="dom" />
import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LINTEL_API } from '../core/api';
import { Workspace } from '../core/workspace';
import { AgendaPanel } from './agenda-panel';
import { ChangePanel } from './change-panel';
import { CoveragePanel } from './coverage-panel';
import { holdFocus, type PendingState } from './pending-state';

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

function create<T>(type: new () => T, artifacts: object, onLeave: (leave: () => void) => void = () => {}): T {
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { artifacts } },
    { provide: Workspace, useValue: { run: (action: () => Promise<unknown>) => action() } },
    { provide: ElementRef, useValue: { nativeElement: { contains: () => false, querySelectorAll: () => [], querySelector: () => null } } },
  ] });
  const panel = runInInjectionContext(injector, () => new type());
  onLeave(() => injector.destroy());
  Object.assign(panel as object, { projectId: signal('A') });
  (panel as { state: PendingState }).state.reset('A');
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
  expect([panel.clear(), panel.pending()]).toEqual([false, 0]);
  panel['view'].set({ items: [item('a', 'pergunta'), item('b', 'pendencia', 'resolvido'), item('c', 'fala'), item('d', 'pendencia', 'desconhecido')] } as never);
  expect([panel.clear(), panel.pending()]).toEqual([false, 2]);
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
  Object.assign(panel, { projectId: signal('B') });
  panel['state'].reset('B');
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
  panel['state'].reset('B');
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

it('"Tentar de novo" sem nenhuma fala marcada não pede nada', async () => {
  const decide = vi.fn().mockRejectedValueOnce(new Error('disco cheio')).mockResolvedValue(coverage(gap('00:40')));
  const panel = create(CoveragePanel, { decideCoverage: decide });
  Object.assign(panel, { canAsk: signal(true) });
  const asked = vi.fn();
  panel.ask.subscribe(asked);
  panel['view'].set(coverage(gap('00:40')));
  panel['toggle'](gap('00:40'));
  await panel['create']();
  panel['toggle'](gap('00:40'));
  await panel['state'].failed()!.retry();
  expect(decide).toHaveBeenCalledTimes(1);
  expect(asked).not.toHaveBeenCalled();
  // Não há mais o que tentar: o erro sai junto.
  expect(panel['state'].failed()).toBeNull();
});

it('trocar de etapa durante a gravação não leva o pedido à conversa errada', async () => {
  const written = deferred<ReturnType<typeof coverage>>();
  const panel = create(CoveragePanel, { decideCoverage: () => written.promise });
  const canAsk = signal(true);
  Object.assign(panel, { canAsk });
  const asked = vi.fn();
  panel.ask.subscribe(asked);
  panel['view'].set(coverage(gap('00:40')));
  panel['toggle'](gap('00:40'));
  const creating = panel['create']();
  canAsk.set(false);
  written.resolve(coverage(gap('00:40')));
  await creating;
  expect(asked).not.toHaveBeenCalled();
  expect(panel['chosen']()).toHaveLength(1);
});

it('sair de Requisitos antes de o pedido ir à conversa desfaz o "já pedido"', async () => {
  const written = deferred<ReturnType<typeof coverage>>();
  const decide = vi.fn().mockReturnValueOnce(written.promise).mockResolvedValue(coverage(gap('00:40')));
  let leave!: () => void;
  const panel = create(CoveragePanel, { decideCoverage: decide }, (run) => (leave = run));
  Object.assign(panel, { canAsk: signal(true) });
  const asked = vi.fn();
  panel.ask.subscribe(asked);
  // A segunda já tinha sido pedida numa vez anterior: esse pedido chegou ao agente e continua valendo.
  panel['view'].set(coverage(gap('00:40'), { ...gap('01:05'), asked: true }));
  panel['toggle'](gap('00:40'));
  panel['toggle'](gap('01:05'));
  const creating = panel['create']();
  leave();
  written.resolve(coverage({ ...gap('00:40'), asked: true }, { ...gap('01:05'), asked: true }));
  await creating;
  expect(asked).not.toHaveBeenCalled();
  expect(decide.mock.calls.slice(1)).toEqual([['A', [{ meeting: '2026-12-10-1400', time: '00:40' }], null]]);
});

it('o painel montado de novo durante a gravação espera por ela antes de ler', async () => {
  const written = deferred<ReturnType<typeof coverage>>();
  let decided = false;
  const artifacts = { coverage: async () => (decided ? coverage() : coverage(gap('00:40'))), decideCoverage: () => written.promise };
  const before = create(CoveragePanel, artifacts);
  before['view'].set(coverage(gap('00:40')));
  const writing = before['decide']([gap('00:40')], 'nao');
  const after = create(CoveragePanel, artifacts);
  const loading = after['load']();
  await Promise.resolve();
  decided = true;
  written.resolve(coverage());
  await Promise.all([writing, loading]);
  expect([after['view']() !== null, after.pending()]).toEqual([true, 0]);
});

it('gravação que falha não prende a leitura seguinte', async () => {
  const panel = create(CoveragePanel, { coverage: async () => coverage(gap('00:40')), decideCoverage: () => Promise.reject(new Error('disco cheio')) });
  await panel['decide']([gap('00:40')], 'nao');
  await panel['load']();
  expect(panel.pending()).toBe(1);
});

it('exportar o PDF não descarta a leitura que está a caminho', async () => {
  const read = deferred<unknown>();
  const panel = create(AgendaPanel, { agenda: () => read.promise, exportAgendaPdf: async () => 'pauta.pdf' });
  const loading = panel.refresh();
  await panel['exportPdf']();
  read.resolve({ items: [item('a', 'pergunta')], problems: [] });
  await loading;
  expect(panel.pending()).toBe(1);
});

it('ir a outro projeto e voltar durante a gravação não traz a fala decidida de volta', async () => {
  const written = deferred<ReturnType<typeof coverage>>();
  let decided = false;
  const panel = create(CoveragePanel, { coverage: async () => (decided ? coverage() : coverage(gap('00:40'))), decideCoverage: () => written.promise });
  panel['view'].set(coverage(gap('00:40')));
  const writing = panel['decide']([gap('00:40')], 'nao');
  panel['state'].reset('B');
  panel['state'].reset('A');
  const loading = panel['load']();
  decided = true;
  written.resolve(coverage());
  await Promise.all([writing, loading]);
  expect(panel.pending()).toBe(0);
});

it('aviso de arquivo com problema não conta como nada pendente', () => {
  const problems = ['reuniao.md: linha ilegível'];
  const cover = create(CoveragePanel, {});
  cover['view'].set({ ...coverage(), problems } as never);
  const agenda = create(AgendaPanel, {});
  agenda['view'].set({ items: [], problems } as never);
  expect([cover.clear(), agenda.clear()]).toEqual([false, false]);
  cover['view'].set(coverage());
  agenda['view'].set({ items: [], problems: [] } as never);
  expect([cover.clear(), agenda.clear()]).toEqual([true, true]);
});

it('erro de gravação na tela não divide lugar com "Nada pendente"', async () => {
  const fail = () => Promise.reject(new Error('disco cheio'));
  const cover = create(CoveragePanel, { decideCoverage: fail });
  cover['view'].set(coverage());
  await cover['decide']([gap('00:40')], null);
  const agenda = create(AgendaPanel, { buildAgenda: fail });
  agenda['view'].set({ items: [], problems: [] } as never);
  await agenda['build']();
  expect([cover.clear(), agenda.clear()]).toEqual([false, false]);
});

it('sem item na lista, o foco vai à primeira reserva da ordem pedida, não da ordem da tela', () => {
  const focus = vi.fn();
  const button = {};
  const host = {
    contains: () => true,
    querySelectorAll: () => [],
    querySelector: (selector: string) => ({ focus: () => focus(selector) }),
  };
  vi.stubGlobal('document', { activeElement: button, body: button, getElementById: () => null });
  holdFocus(host as never, {} as never, '.item', '.desfazer', 'h3')();
  expect(focus).toHaveBeenCalledExactlyOnceWith('.desfazer');
});
