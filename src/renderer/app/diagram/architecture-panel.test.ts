import '@angular/compiler';
import { signal } from '@angular/core';
import { expect, it, vi } from 'vitest';
import type { ArchitectureView, DecisionHunch, HunchesBeside } from '../../../shared/contracts';
import { decisionsVersion } from '../../../shared/decisions-version';
import { noPositions, type DiagramPositions } from '../../../shared/diagram-positions';
import { ArchitecturePanel, hunchesOn } from './architecture-panel';
import { PositionSaver } from './position-saver';

const at = (x: number): DiagramPositions => ({ ...noPositions(), LR: { a: { x, y: 0 } } });

// Exercita o load real com o PositionSaver real, sem montar o DOM.
function panel() {
  let file = at(1);
  let release = (): void => undefined;
  const saver = new PositionSaver(async (_id, positions) => {
    await new Promise<void>((resolve) => (release = resolve));
    file = positions;
    return true;
  });
  const architecture = vi.fn(async () => ({ diagram: null, positions: structuredClone(file) }) as unknown as ArchitectureView);
  const state = {
    api: { artifacts: { architecture }, hunch: { beside: async () => null } },
    beside: signal<HunchesBeside | null>(null),
    ws: { run: async (action: () => Promise<unknown>) => (await action(), true) },
    projectId: () => 'p',
    view: signal<ArchitectureView | null>(null),
    selected: signal<string | null>(null),
    positions: signal(at(1)),
    moves: 0,
    saver,
  };
  return {
    ...state,
    architecture,
    move: (positions: DiagramPositions) => ArchitecturePanel.prototype['move'].call(state, positions),
    load: () => ArchitecturePanel.prototype['load'].call(state),
    release: () => release(),
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

it.each(['esperando o temporizador', 'já a caminho do disco'])('load com uma posição %s espera a gravação, e a caixa não volta', async (when) => {
  const p = panel();
  p.move(at(9));
  if (when !== 'esperando o temporizador') void p.saver.write();
  p.load();
  await settle();
  expect(p.architecture).not.toHaveBeenCalled();
  p.release();
  await vi.waitFor(() => expect(p.view()).not.toBeNull());
  expect(p.positions()).toEqual(at(9));
});

const architecture = {
  components: [{ node: 'api', role: 'Recebe os pedidos.', requirements: ['RF-01'] }],
  chokepoints: [{ node: 'api', risk: 'r', mitigation: 'm', decisions: ['D-02'] }],
  decisions: [{ id: 'D-01', nodes: ['banco'] }, { id: 'D-02', nodes: [] }, { id: 'D-03', nodes: ['api'] }],
};

const HUNCH: DecisionHunch = { decision: 'D-01', question: 'Onde ficam os pedidos?', answer: 'Num banco só' };

function choosing(data: unknown) {
  const state = {
    view: signal({ architecture: data, requirements: [], diagram: { nodes: [{ id: 'api', label: 'API' }] } }),
    selected: signal<string | null>(null),
    hunches: () => new Map([['D-02', HUNCH]]),
  };
  return { ...state, item: () => ArchitecturePanel.prototype['describeItem'].call(state) };
}

it('o item escolhido leva o papel, os chokepoints e só as decisões dele', () => {
  const p = choosing(architecture);
  expect(p.item()).toBeNull();
  p.selected.set('api');
  const item = p.item()!;
  expect([item.node.label, item.component?.role, item.chokepoints.length, item.decisions.map((d) => d.id)]).toEqual(['API', 'Recebe os pedidos.', 1, ['D-02', 'D-03']]);
  expect(item.hunches.get('D-02')).toBe(HUNCH);
});

it('sem arquitetura válida, ou com o nó fora do diagrama, não há detalhe', () => {
  const none = choosing(null);
  none.selected.set('api');
  expect(none.item()).toBeNull();
  const gone = choosing(architecture);
  gone.selected.set('sumiu');
  expect(gone.item()).toBeNull();
});

const DECISION = { id: 'D-01', nodes: [], title: 'Um banco só', framing: { question: 'Onde guardar os pedidos?' } };
const linked = (decision: object = DECISION): HunchesBeside => ({ version: decisionsVersion([decision] as never), hunches: [HUNCH] });

/** O load e o cálculo reais do painel, com o que o app devolve de cada projeto. */
function beside(read: (id: string) => Promise<HunchesBeside | null>) {
  const project = signal('a');
  const view = signal<ArchitectureView | null>(null);
  const state = {
    api: { artifacts: { architecture: async () => ({ architecture: { decisions: [DECISION] }, diagram: null, positions: noPositions() }) }, hunch: { beside: read } },
    ws: { run: (action: () => Promise<unknown>) => action() },
    projectId: project,
    view,
    beside: signal<HunchesBeside | null>(null),
    selected: signal<string | null>(null),
    positions: signal(noPositions()),
    moves: 0,
    saver: { write: async () => undefined },
  };
  const load = () => ArchitecturePanel.prototype['load'].call(state as never);
  const shown = () => hunchesOn(state.beside(), view()).get('D-01')?.answer;
  return { project, view, load, shown };
}

it('o palpite aparece ao lado da decisão e some quando é apagado', async () => {
  let stored: HunchesBeside | null = linked();
  const p = beside(async () => stored);
  p.load();
  await settle();
  expect(p.shown()).toBe('Num banco só');
  stored = null;
  p.load();
  await settle();
  expect([p.shown(), p.view() !== null]).toEqual([undefined, true]);
});

it.each([
  ['outro título', { ...DECISION, title: 'Dois bancos' }],
  ['outra pergunta', { ...DECISION, framing: { question: 'Quem apaga os pedidos?' } }],
])('ligado a uma decisão com %s, o palpite não aparece na que está na tela', async (_name, decision) => {
  const p = beside(async () => linked(decision));
  p.load();
  await settle();
  expect([p.shown(), p.view() !== null]).toEqual([undefined, true]);
});

it.each<[string, () => Promise<never>]>([
  ['falha', () => Promise.reject(new Error('banco ocupado'))],
  ['demora', () => new Promise(() => undefined)],
])('a leitura do palpite que %s não segura a arquitetura', async (_name, read) => {
  const p = beside(read);
  p.load();
  await settle();
  expect([p.shown(), p.view() !== null]).toEqual([undefined, true]);
});

it('trocou de projeto durante a leitura: o palpite do anterior não entra', async () => {
  let release = (): void => undefined;
  const p = beside(async (id) => (id === 'a' ? (await new Promise<void>((resolve) => (release = resolve)), linked()) : null));
  p.load();
  await settle();
  p.project.set('b');
  p.load();
  await settle();
  release();
  await settle();
  expect([p.shown(), p.view() !== null]).toEqual([undefined, true]);
});

it.each([['Escape', true, true, 1], ['Escape', true, false, 0], ['Escape', false, true, 0], ['End', true, true, 0]])('%s com um flutuante aberto (%s) e à vista (%s) fecha só ele e devolve o foco ao botão', (key, open, visible, times) => {
  const button = { focus: vi.fn() };
  const float = { checkVisibility: () => visible, hidePopover: vi.fn(), previousElementSibling: button };
  const event = { key, preventDefault: vi.fn(), stopPropagation: vi.fn() };
  ArchitecturePanel.prototype['closeFloat'].call(
    { host: { nativeElement: { querySelector: () => (open ? float : null) } } } as never,
    event as never,
  );
  for (const call of [float.hidePopover, button.focus, event.preventDefault, event.stopPropagation]) expect(call).toHaveBeenCalledTimes(times);
});
