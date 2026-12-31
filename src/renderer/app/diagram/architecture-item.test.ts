import '@angular/compiler';
import { ChangeDetectorRef, computed, ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { afterEach, expect, it, vi } from 'vitest';
import { noPositions } from '../../../shared/diagram-positions';
import { DiagramView } from './diagram-view';

const effects = vi.hoisted(() => [] as ((onCleanup: () => void) => void)[]);
vi.mock('@angular/core', async (original) => ({
  ...await original<typeof import('@angular/core')>(),
  effect: (run: () => void) => void effects.push(run),
}));
afterEach(() => void vi.unstubAllGlobals());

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

/** `height` é o do espaço; o quadro fica com o que sobra das margens. */
function fitting({ width, height, top = 34, bottom = 34 }: { width: number; height: number; top?: number; bottom?: number }) {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  const layout = { direction: 'LR', width: 1000, height: 500, nodes: [] };
  const style: Record<string, string> = {};
  const frame = {
    offsetWidth: width,
    get offsetHeight() {
      return height - parseInt(style['marginTop'] ?? '0') - parseInt(style['marginBottom'] ?? '0');
    },
    style,
  };
  const state = {
    frame: () => ({ nativeElement: frame }),
    above: () => ({ nativeElement: { offsetHeight: top } }),
    below: () => ({ nativeElement: { offsetHeight: bottom } }),
    layouts: [layout],
    full: () => true,
    expanded: () => false,
    placed: () => noPositions(),
    arrangedLayouts: () => [layout],
    base: signal<unknown>(null),
    zoom: signal(0.9),
    reserve: () => call('reserve', state),
    keepInView: vi.fn(),
    style,
  };
  call('fit', state);
  return state;
}

it('escondido, o quadro tem largura 0 e o zoom não muda', () => {
  const state = fitting({ width: 0, height: 0 });
  expect([state.zoom(), state.base()]).toEqual([0.9, null]);
});

it('na área toda, o zoom sai do tamanho do quadro, e um quadro mais estreito encolhe o desenho', () => {
  expect(fitting({ width: 1200, height: 700 }).zoom()).toBe(1);
  expect(fitting({ width: 800, height: 700 }).zoom()).toBeCloseTo((800 - 34) / 1000);
});

it('o quadro deixa livre a altura real do que flutua em cima e embaixo', () => {
  const one = fitting({ width: 1200, height: 514 });
  expect(one.style).toEqual({ marginTop: '54px', marginBottom: '54px' });
  expect(one.zoom()).toBeCloseTo((514 - 108 - 2) / 500);
  const two = fitting({ width: 1200, height: 600, top: 80, bottom: 0 });
  expect(two.style).toEqual({ marginTop: '100px', marginBottom: '12px' });
  expect(two.zoom()).toBeCloseTo((600 - 112 - 2) / 500);
});

it('com o agente trabalhando, a seta não move a caixa e diz o motivo', () => {
  const keep = vi.fn();
  const announce = signal('');
  const state = { movable: () => true, base: () => ({ direction: 'LR' }), why: () => 'O agente está trabalhando.', announce, keep };
  call('arrows', state, { altKey: true, key: 'ArrowUp', preventDefault: () => undefined }, { node: { id: 'a' }, inside: 0 });
  expect([announce(), keep.mock.calls.length]).toEqual(['O agente está trabalhando.', 0]);
});

it('mover uma caixa com um grupo recolhido guarda o lugar das que estão dentro dele, nas duas direções', () => {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  const emit = vi.fn();
  const at = { x: 1, y: 2 };
  const state = {
    placement: () => ({ shift: { x: 0, y: 0 } }),
    positions: () => ({ LR: { api: at, loja: at }, TB: { banco: at } }),
    diagram: () => ({ nodes: ['loja', 'api', 'banco'].map((id) => ({ id })) }),
    moved: { emit },
    announce: signal(''),
    zoom: signal(1),
  };
  // No desenho, `api` e `banco` são a caixa do grupo `nuvem`.
  const base = { direction: 'LR', nodes: ['loja', 'nuvem'].map((id) => ({ node: { id, group: null }, inside: id === 'nuvem' ? 2 : 0, x: 0, y: id === 'nuvem' ? 200 : 0, width: 100, height: 50 })), groups: [], edges: [] };
  call('keep', state, base, { api: at, loja: { x: 9, y: 9 } }, 'ok', 'loja');
  expect(emit).toHaveBeenCalledWith({ LR: { api: at, loja: { x: 9, y: 9 } }, TB: { banco: at } });
});

it('o diagrama trocado com a vista escondida e o zoom mexido aparece ao voltar', async () => {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  let resized = (): void => undefined;
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resized = callback; }
    observe() {}
    disconnect() {}
  });
  effects.length = 0;
  const injector = Injector.create({ providers: [
    { provide: ChangeDetectorRef, useValue: { detectChanges: () => undefined } },
    { provide: ElementRef, useValue: { nativeElement: {} } },
  ] });
  const diagram = runInInjectionContext(injector, () => new DiagramView());
  const element = (width: number) => ({ offsetWidth: width, offsetHeight: 600, clientWidth: width, clientHeight: 600, scrollLeft: 0, scrollTop: 0, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) });
  const frame = element(1200);
  const layout = (id: string) => ({ direction: 'LR', width: 1000, height: 500, nodes: [{ node: { id }, x: 0, y: 0, width: 100, height: 50 }], groups: [], edges: [] });
  let file = layout('antigo');
  Object.assign(diagram, {
    diagram: () => ({ nodes: [], groups: [], edges: [] }),
    frame: () => ({ nativeElement: frame }),
    above: () => ({ nativeElement: element(100) }),
    below: () => ({ nativeElement: element(100) }),
    full: () => true,
    follow: () => undefined,
    drawn: { emit: () => undefined },
    getLayouts: async () => [file],
  });
  const redraw = async () => {
    for (const run of effects) run(() => undefined);
    await new Promise((resolve) => setTimeout(resolve));
  };
  const onScreen = () => diagram['layout']()?.nodes.map((n) => n.node.id);
  await redraw();
  expect(onScreen()).toEqual(['antigo']);

  diagram['scale'](1 / 1.2);
  frame.offsetWidth = 0;
  resized();
  file = layout('novo');
  await redraw();
  frame.offsetWidth = 1200;
  resized();
  expect(onScreen()).toEqual(['novo']);
});
