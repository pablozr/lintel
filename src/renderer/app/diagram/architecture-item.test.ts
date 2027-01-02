import '@angular/compiler';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

it('só arrastar uma caixa explica por que ela não sai do lugar; o fundo nunca', () => {
  const frame = { setPointerCapture: vi.fn(), scrollTo: vi.fn(), scrollLeft: 0, scrollTop: 0 };
  const at = (x: number, buttons: number, box: boolean) =>
    ({ type: 'pointermove', button: 0, buttons, pointerId: 1, clientX: x, clientY: 0, target: { closest: () => (box ? {} : null) } });
  const press = (ends: 'pointerUp' | 'cancelDrag' | null) => {
    const state = Object.assign(Object.create(DiagramView.prototype) as object, view({ view: signal({ path: [], targets: new Map() }) }), {
      movable: () => true, draggable: () => false, frame: () => ({ nativeElement: frame }), panning: signal(null), tried: signal(false), held: null,
    });
    // O clique no grupo passa pela caixa e chega ao quadro.
    call('startDrag', state, at(0, 1, true), {});
    call('startPan', state, at(0, 1, true));
    if (ends) call(ends, state, at(0, 0, true));
    return state;
  };
  for (const ends of ['pointerUp', 'cancelDrag', null] as const) {
    const state = press(ends);
    // Sem fim, o botão foi solto fora do quadro: quem limpa é o arraste do fundo.
    if (ends !== 'cancelDrag') call('startPan', state, at(200, 1, false));
    call('pointerMove', state, at(260, 1, false));
    expect([ends, state.tried()]).toEqual([ends, false]);
  }
  const box = press(null);
  call('pointerMove', box, at(60, 1, true));
  expect(box.tried()).toBe(true);
});

it('pointerUp sozinho já esquece a caixa', () => {
  const state = { ...view(), panning: signal(null), held: { x: 0, y: 0 } };
  call('pointerUp', state, {});
  expect(state.held).toBeNull();
});

it('sem nada para sair, o Esc segue adiante', () => {
  const event = { stopPropagation: vi.fn() };
  call('escapeView', view(), event);
  expect(event.stopPropagation).not.toHaveBeenCalled();
});

/** O tamanho é o do quadro, já sem o que os controles ocupam. */
function fitting({ width, height }: { width: number; height: number }) {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  const layout = { direction: 'LR', width: 1000, height: 500, nodes: [] };
  const frame = { offsetWidth: width, offsetHeight: height };
  const state = {
    frame: () => ({ nativeElement: frame }),
    layouts: [layout],
    full: () => true,
    expanded: () => false,
    placed: () => noPositions(),
    arrangedLayouts: () => [layout],
    base: signal<unknown>(null),
    zoom: signal(0.9),
    keepInView: vi.fn(),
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
  expect(fitting({ width: 920, height: 700 }).zoom()).toBeCloseTo((920 - 34) / 1000);
});

it('na área toda, um quadro mais baixo também encolhe o desenho', () => {
  expect(fitting({ width: 1200, height: 456 }).zoom()).toBeCloseTo((456 - 2) / 500);
});

it('sem caber, o desenho rola em vez de encolher: o nome de 13px não passa para baixo de 11px', () => {
  expect(13 * fitting({ width: 500, height: 200 }).zoom()).toBeGreaterThanOrEqual(11);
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

/** O diagrama com os efeitos dele, num quadro de 1200×600; `resized` é o aviso do navegador. */
function mounted() {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  const observed: unknown[] = [];
  let resized = (): void => undefined;
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resized = callback; }
    observe(element: unknown) { observed.push(element); }
    disconnect() {}
  });
  effects.length = 0;
  const injector = Injector.create({ providers: [
    { provide: ChangeDetectorRef, useValue: { detectChanges: () => undefined } },
    { provide: ElementRef, useValue: { nativeElement: {} } },
  ] });
  const diagram = runInInjectionContext(injector, () => new DiagramView());
  const frame = { offsetWidth: 1200, offsetHeight: 600, clientWidth: 1200, clientHeight: 600, style: Object.freeze({}) };
  const layout = (id: string) => ({ direction: 'LR', width: 1000, height: 500, nodes: [{ node: { id }, x: 0, y: 0, width: 100, height: 50 }], groups: [], edges: [] });
  const file = { layout: layout('antigo') };
  Object.assign(diagram, {
    diagram: () => ({ nodes: [], groups: [], edges: [] }),
    frame: () => ({ nativeElement: frame }),
    full: () => true,
    follow: () => undefined,
    drawn: { emit: () => undefined },
    getLayouts: async () => [file.layout],
  });
  const redraw = async () => {
    for (const run of effects) run(() => undefined);
    await new Promise((resolve) => setTimeout(resolve));
  };
  return { diagram, frame, file, layout, observed, redraw, resized: () => resized() };
}

it('o diagrama trocado com a vista escondida e o zoom mexido aparece ao voltar', async () => {
  const { diagram, frame, file, layout, redraw, resized } = mounted();
  const onScreen = () => diagram['layout']()?.nodes.map((n) => n.node.id);
  await redraw();
  expect(onScreen()).toEqual(['antigo']);

  diagram['scale'](1 / 1.2);
  frame.offsetWidth = 0;
  resized();
  file.layout = layout('novo');
  await redraw();
  frame.offsetWidth = 1200;
  resized();
  expect(onScreen()).toEqual(['novo']);
});

it('o quadro que muda de tamanho reencaixa o desenho sem escrever no próprio estilo', async () => {
  // Escrever nele dentro do aviso muda o que se observa: é o "ResizeObserver loop". O estilo congelado acusa.
  const { diagram, frame, observed, redraw, resized } = mounted();
  await redraw();
  expect(observed).toEqual([frame]);
  expect(diagram['zoom']()).toBe(1);

  // Os controles quebraram em duas linhas, e o quadro ficou mais baixo.
  frame.offsetHeight = 452;
  resized();
  expect(diagram['zoom']()).toBeCloseTo(450 / 500);

  diagram['scale'](1.2);
  frame.offsetHeight = 600;
  resized();
  expect(diagram['zoom']()).toBeCloseTo((450 / 500) * 1.2);
});

it('o tamanho do desenho não anima: com movimento reduzido, o foco ao voltar rolaria pela medida velha', () => {
  const source = readFileSync(join(import.meta.dirname, 'diagram-view.ts'), 'utf8');
  expect(/\.quadro > svg \{([^}]*)\}/.exec(source)![1]).toContain('transition-property: none;');
});

it('nada dentro do desenho anima a posição: o símbolo no lugar velho esticava a caixa, e ela ficava fora da vista', () => {
  const source = readFileSync(join(import.meta.dirname, 'diagram-view.ts'), 'utf8');
  // Sem peso (:where), para as transições de cor e de opacidade das caixas continuarem valendo.
  expect(/:where\(\.quadro > svg \*\) \{([^}]*)\}/.exec(source)?.[1]).toContain('transition-property: none;');
});
