import '@angular/compiler';
import { computed, signal } from '@angular/core';
import { expect, it, vi } from 'vitest';
import type { AnsweredHunch, ArchitectureView } from '../../../shared/contracts';
import { noPositions, type DiagramPositions } from '../../../shared/diagram-positions';
import { matchHunches } from '../../../shared/hunch-match';
import { ArchitecturePanel } from './architecture-panel';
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
    api: { artifacts: { architecture }, hunch: { answered: async () => [] } },
    answered: signal<AnsweredHunch[]>([]),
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

const HUNCH: AnsweredHunch = { question: 'Onde ficam os pedidos?', options: ['Num banco só', 'Num banco próprio'], answer: 'Num banco só' };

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

/** O load real lendo os palpites de cada projeto; `hunches` é o mesmo cálculo do painel. */
function beside(read: (id: string) => Promise<AnsweredHunch[]>) {
  const project = signal('a');
  const view = signal<ArchitectureView | null>(null);
  const answered = signal<AnsweredHunch[]>([]);
  const decision = { id: 'D-01', nodes: [], title: 'Um banco só', alternatives: [], framing: { question: 'Onde ficam os pedidos?', options: [{ option: 'Num banco só' }, { option: 'Num banco próprio' }] } };
  const state = {
    api: { artifacts: { architecture: async () => ({ architecture: { decisions: [decision] }, diagram: null, positions: noPositions() }) }, hunch: { answered: read } },
    ws: { run: (action: () => Promise<unknown>) => action() },
    projectId: project,
    view,
    answered,
    selected: signal<string | null>(null),
    positions: signal(noPositions()),
    moves: 0,
    saver: { write: async () => undefined },
  };
  const load = () => ArchitecturePanel.prototype['load'].call(state as never);
  const shown = computed(() => matchHunches(answered(), view()?.architecture?.decisions ?? []).get('D-01')?.answer);
  return { project, view, load, shown };
}

it('o palpite aparece ao lado da decisão e some quando é apagado', async () => {
  let stored = [HUNCH];
  const p = beside(async () => stored);
  p.load();
  await settle();
  expect(p.shown()).toBe('Num banco só');
  stored = [];
  p.load();
  await settle();
  expect([p.shown(), p.view() !== null]).toEqual([undefined, true]);
});

it('se a leitura do palpite falhar, a arquitetura aparece sem ele', async () => {
  const p = beside(() => Promise.reject(new Error('banco ocupado')));
  p.load();
  await settle();
  expect([p.shown(), p.view() !== null]).toEqual([undefined, true]);
});

it('trocou de projeto durante a leitura: o palpite do anterior não entra', async () => {
  let release = (): void => undefined;
  const p = beside(async (id) => (id === 'a' ? (await new Promise<void>((resolve) => (release = resolve)), [HUNCH]) : []));
  p.load();
  await settle();
  p.project.set('b');
  p.load();
  await settle();
  release();
  await settle();
  expect([p.shown(), p.view() !== null]).toEqual([undefined, true]);
});

it.each([['Escape', true, 1], ['Escape', false, 0], ['End', true, 0]])('%s com um flutuante aberto (%s) fecha só ele e devolve o foco ao botão', (key, open, times) => {
  const button = { focus: vi.fn() };
  const float = { hidePopover: vi.fn(), previousElementSibling: button };
  const event = { key, preventDefault: vi.fn(), stopPropagation: vi.fn() };
  ArchitecturePanel.prototype['closeFloat'].call(
    { host: { nativeElement: { querySelector: () => (open ? float : null) } } } as never,
    event as never,
  );
  for (const call of [float.hidePopover, button.focus, event.preventDefault, event.stopPropagation]) expect(call).toHaveBeenCalledTimes(times);
});
