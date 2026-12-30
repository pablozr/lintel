import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import type { Watch } from '@angular/core/primitives/signals';
import { beforeEach, expect, it, vi } from 'vitest';
import type { StageId, StageSummary } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Workspace } from '../core/workspace';
import { MeetingNav } from '../meetings/meeting-nav';
import { SourcesTab } from './sources-tab';

const pending = vi.hoisted(() => new Set<{ run(): void }>());
vi.mock('@angular/core', async (original) => {
  const signals = await import('@angular/core/primitives/signals');
  return {
    ...await original<typeof import('@angular/core')>(),
    effect: (run: () => void) => signals.createWatch(() => run(), (dirty: Watch) => pending.add(dirty), true).notify(),
    afterNextRender: (run: () => void) => run(),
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

beforeEach(() => pending.clear());

const STAGES = (['reunioes', 'ata', 'requisitos', 'arquitetura', 'roadmap'] as const).map((id) => ({ id, label: id, status: 'aprovada' }) as StageSummary);
const MEETING = '2026-12-20-1400';

function setup(start: StageId = 'requisitos', nav = new MeetingNav(), querySelector: (selector: string) => unknown = () => null) {
  const documents = vi.fn(async (project: string, stage: StageId) => [{ path: stage === 'ata' ? `${MEETING}.md` : `${project}-${stage}.md`, content: `# ${stage}\n\nTexto` }]);
  const api = { projects: { documents, history: async () => [] }, meetings: { list: async () => [{ id: MEETING }] } };
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: api },
    { provide: Workspace, useValue: { run: (action: () => Promise<void>) => action(), verification: () => null } },
    { provide: MeetingNav, useValue: nav },
    { provide: ElementRef, useValue: { nativeElement: { querySelector, querySelectorAll: () => [], contains: () => false } } },
  ] });
  const tab = runInInjectionContext(injector, () => new SourcesTab());
  const projectId = signal('A');
  const viewed = signal<StageId>(start);
  const active = signal(true);
  Object.assign(tab, { projectId, viewed, active, stages: signal(STAGES), revision: signal(0) });
  return { tab, nav, projectId, viewed, active, documents };
}

it('abre na fonte mais próxima e lê só quando a aba está na frente', async () => {
  const { tab, active, documents } = setup();
  active.set(false);
  await settle();
  expect(documents).not.toHaveBeenCalled();
  active.set(true);
  await settle();
  expect([tab['source'](), tab['doc']()?.title]).toEqual(['ata', 'ata']);
  expect(tab['sources']().map((s) => s.id)).toEqual(['reunioes', 'ata']);
});

it('a Reunião sempre é uma fonte; a primeira etapa não tem nenhuma', async () => {
  const { tab, viewed } = setup('roadmap');
  await settle();
  expect(tab['sources']().map((s) => s.id)).toEqual(['reunioes', 'requisitos', 'arquitetura']);
  viewed.set('reunioes');
  await settle();
  expect([tab['sources'](), tab['source']()]).toEqual([[], null]);
});

it('resposta atrasada de outro projeto não aparece', async () => {
  const { tab, projectId, documents } = setup();
  let late!: (docs: { path: string; content: string }[]) => void;
  documents.mockReturnValueOnce(new Promise((resolve) => (late = resolve)));
  await settle();
  projectId.set('B');
  await settle();
  late([{ path: 'velho.md', content: '# Velho' }]);
  await settle();
  expect(tab['doc']()?.title).toBe('ata');
});

it('o tempo citado dentro de uma fonte abre a reunião certa', async () => {
  const { tab, nav } = setup();
  await settle();
  tab['openTime']({ seconds: 12, meeting: null });
  expect(nav.reading()).toMatchObject({ projectId: 'A', meetingId: MEETING, at: 12 });
  tab['openTime']({ seconds: 3, meeting: '2026-12-01-0900' });
  expect(nav.reading()).toMatchObject({ meetingId: '2026-12-01-0900', at: 3 });
});

it('lendo um trecho, a fonte é a Reunião; escolher outra fecha a leitura', async () => {
  const { tab, nav } = setup('arquitetura');
  nav.open('A', MEETING, 5);
  await settle();
  expect(tab['source']()).toBe('reunioes');
  tab['choose']('ata');
  expect([nav.reading(), tab['source']()]).toEqual([null, 'ata']);
});

it('o requisito pedido pela arquitetura abre os requisitos como fonte', async () => {
  const { tab, nav } = setup('arquitetura');
  nav.open('A', MEETING);
  tab.showRequirement('RF-01');
  await settle();
  expect([nav.reading(), tab['source'](), tab['doc']()?.title]).toEqual([null, 'requisitos', 'requisitos']);
});

it('a reunião que ficou aberta na etapa Reunião não toma as Fontes da etapa seguinte', async () => {
  const { tab, nav, viewed } = setup('reunioes');
  nav.open('A', MEETING, 5);
  await settle();
  viewed.set('requisitos');
  await settle();
  expect([tab['reading'](), tab['source']()]).toEqual([null, 'ata']);
});

it('a leitura mais nova da mesma fonte vence a que chega depois dela', async () => {
  const { tab, documents } = setup();
  let late!: (docs: { path: string; content: string }[]) => void;
  documents.mockReturnValueOnce(new Promise((resolve) => (late = resolve)));
  await settle();
  tab['retry']();
  await settle();
  late([{ path: 'velho.md', content: '# Velho' }]);
  await settle();
  expect(tab['doc']()?.title).toBe('ata');
});

it('a falha de leitura fica na aba, em português, mesmo com o projeto relido, e tenta de novo', async () => {
  const { tab, documents } = setup();
  const project = { id: 'A', stages: STAGES };
  const api = { projects: { open: async () => project } };
  const ws = runInInjectionContext(Injector.create({ providers: [{ provide: LINTEL_API, useValue: api }] }), () => new Workspace());
  ws.projects.set([project] as never);
  ws.view.set({ kind: 'projeto', id: 'A', stage: 'requisitos' });
  Object.assign(tab, { ws });
  documents.mockRejectedValueOnce(new Error('sem permissão'));
  await settle();
  await ws.refresh('A');
  expect([tab['failure'](), tab['content']()]).toEqual(['sem permissão', null]);
  tab['retry']();
  await settle();
  expect([tab['failure'](), tab['doc']()?.title]).toEqual([null, 'ata']);
});

it('a leitura que já estava aberta quando a aba é montada não toma as Fontes', async () => {
  const nav = new MeetingNav();
  nav.open('A', MEETING, 5);
  const { tab } = setup('requisitos', nav);
  await settle();
  expect([tab['reading'](), tab['source']()]).toEqual([null, 'ata']);
});

it('o tempo citado com o painel fechado abre em Fontes, mesmo no mesmo instante da montagem', async () => {
  const { tab, nav, active } = setup();
  active.set(false);
  nav.open('A', MEETING, 5);
  await settle();
  expect([tab['reading']()?.at, tab['source']()]).toEqual([5, 'reunioes']);
});

it('"Tentar de novo" some ao ser clicado: o foco vai para a fonte escolhida', async () => {
  const focus = vi.fn();
  const { tab } = setup('requisitos', new MeetingNav(), (selector) => (selector === '.seg [aria-pressed="true"]' ? { focus } : null));
  await settle();
  tab['retry']();
  expect(focus).toHaveBeenCalled();
});
