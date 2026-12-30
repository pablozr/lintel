import '@angular/compiler';
import { computed, signal } from '@angular/core';
import { expect, it, vi } from 'vitest';
import { noPositions } from '../../../shared/diagram-positions';
import { DiagramView } from './diagram-view';

// Os comandos do diagrama, sem montar o DOM.
function view(over: Record<string, unknown> = {}) {
  const state = {
    drag: signal(null),
    expanded: signal(false),
    selected: signal<string | null>(null),
    view: signal<{ path: string[]; targets: Map<string, string[]> } | null>(null),
    linked: computed((): string | null => state.selected()),
    up: vi.fn(),
    expand: vi.fn(),
    fold: vi.fn(),
    ...over,
  };
  return state;
}
const call = (name: string, state: object, ...args: unknown[]) =>
  (DiagramView.prototype as unknown as Record<string, (...a: unknown[]) => unknown>)[name]!.call(state, ...args);

it('escolher um nó com a tela ampliada não volta ao documento', () => {
  const state = view({ expanded: signal(true) });
  call('choose', state, { node: { id: 'api' }, inside: 0 });
  expect(state.selected()).toBe('api');
  expect(state.expand).not.toHaveBeenCalled();
});

it('Esc no diagrama inteiro desmarca o item; dentro de um grupo, sobe um nível', () => {
  const event = { stopPropagation: vi.fn() };
  const root = view({ selected: signal<string | null>('api') });
  call('escapeView', root, event);
  expect([root.selected(), event.stopPropagation.mock.calls.length, root.up.mock.calls.length]).toEqual([null, 1, 0]);

  const inside = view({ selected: signal<string | null>('api'), view: signal({ path: ['pagamentos'], targets: new Map() }) });
  call('escapeView', inside, event);
  expect(inside.up).toHaveBeenCalled();
});

it('sem nada para sair, o Esc segue adiante', () => {
  const event = { stopPropagation: vi.fn() };
  call('escapeView', view(), event);
  expect(event.stopPropagation).not.toHaveBeenCalled();
});

function fitting(frame: { offsetWidth: number; offsetHeight: number }, full: boolean) {
  const layout = { direction: 'LR', width: 1000, height: 500, nodes: [] };
  const state = {
    frame: () => ({ nativeElement: frame }),
    layouts: [layout],
    full: () => full,
    expanded: () => false,
    placed: () => noPositions(),
    arrangedLayouts: () => [layout],
    base: signal<unknown>(null),
    zoom: signal(0.9),
  };
  call('fit', state);
  return state;
}

it('escondido, o quadro tem largura 0 e o zoom não muda', () => {
  const state = fitting({ offsetWidth: 0, offsetHeight: 0 }, true);
  expect([state.zoom(), state.base()]).toEqual([0.9, null]);
});

it('na área toda, o zoom sai do tamanho do quadro, e um quadro mais estreito encolhe o desenho', () => {
  vi.stubGlobal('innerHeight', 900);
  const wide = fitting({ offsetWidth: 1200, offsetHeight: 700 }, true);
  const narrow = fitting({ offsetWidth: 800, offsetHeight: 700 }, true);
  const short = fitting({ offsetWidth: 1200, offsetHeight: 514 }, true);
  vi.unstubAllGlobals();
  expect(wide.zoom()).toBe(1);
  expect(narrow.zoom()).toBeCloseTo((800 - 34) / 1000);
  expect(short.zoom()).toBeCloseTo((514 - 114) / 500);
});

it('com o agente trabalhando, a seta não move a caixa e diz o motivo', () => {
  const keep = vi.fn();
  const announce = signal('');
  const state = { movable: () => true, base: () => ({ direction: 'LR' }), why: () => 'O agente está trabalhando.', announce, keep };
  call('arrows', state, { altKey: true, key: 'ArrowUp', preventDefault: () => undefined }, { node: { id: 'a' }, inside: 0 });
  expect([announce(), keep.mock.calls.length]).toEqual(['O agente está trabalhando.', 0]);
});
