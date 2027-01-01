import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { keepPlace, Reveal } from './reveal';

const VIEW = 700;
let frames: (() => void)[];
let listeners: Map<string, () => void>;

beforeEach(() => {
  frames = [];
  listeners = new Map();
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void (frames[id - 1] = () => undefined));
  vi.stubGlobal('window', {
    innerHeight: VIEW,
    addEventListener: (type: string, run: () => void) => listeners.set(type, run),
    removeEventListener: (type: string) => listeners.delete(type),
  });
});
afterEach(() => void vi.unstubAllGlobals());

/** Uma fala em `top`; rolar até ela a põe em `lands`, e `grow` empurra o destino a cada quadro. */
function line(top: number, lands = 300) {
  const state = { top, calls: [] as ScrollIntoViewOptions[] };
  const element = {
    getBoundingClientRect: () => ({ top: state.top, bottom: state.top + 40 }),
    scrollIntoView: (options: ScrollIntoViewOptions) => {
      state.calls.push(options);
      if (options.behavior !== 'smooth') state.top = lands;
    },
  } as unknown as Element;
  return { state, element };
}

/** Desenha até ninguém pedir mais quadro; `before` roda antes de cada um. */
function draw(before: (n: number) => void = () => undefined, max = 1000): number {
  let n = 0;
  for (; n < frames.length && n < max; n++) {
    before(n);
    frames[n]!();
  }
  return n;
}

it('volta à fala enquanto os vizinhos ganham altura, mesmo muitos quadros depois', () => {
  const { state, element } = line(9000);
  new Reveal().show(element, 'center');
  draw((n) => void (n < 12 && (state.top += 200)));
  expect(state.top).toBe(300);
  expect(listeners.size).toBe(0);
});

it('longe não desliza: a rolagem suave miraria a altura estimada', () => {
  for (const top of [5000, -5000]) {
    const { state, element } = line(top);
    new Reveal().show(element, 'nearest', true);
    expect(state.calls[0]!.behavior).toBe('auto');
  }
});

it('perto desliza sem ser interrompida, e corrige se parou fora do lugar', () => {
  const { state, element } = line(900);
  new Reveal().show(element, 'nearest', true);
  draw((n) => {
    if (n < 20) {
      expect(state.calls).toEqual([{ block: 'nearest', behavior: 'smooth' }]);
      state.top -= 5;
    }
  });
  expect(state.top).toBe(300);
});

it.each(['wheel', 'pointerdown', 'keydown'])('com %s no meio, a tela fica onde a pessoa deixou', (type) => {
  const { state, element } = line(9000);
  new Reveal().show(element, 'center');
  draw((n) => {
    if (n !== 2) return;
    listeners.get(type)!();
    state.top = 1234;
  });
  expect(state.top).toBe(1234);
  expect(listeners.size).toBe(0);
});

it('um pedido novo encerra o anterior', () => {
  const [first, second] = [line(9000), line(-9000)];
  const reveal = new Reveal();
  reveal.show(first.element, 'center');
  reveal.show(second.element, 'center');
  first.state.top = 9999;
  draw();
  expect([first.state.top, second.state.top]).toEqual([9999, 300]);
});

it('tocar a fala que está sendo centralizada não troca o centro pela borda', () => {
  const { state, element } = line(9000);
  const reveal = new Reveal();
  reveal.show(element, 'center');
  reveal.show(element, 'nearest', true);
  draw();
  expect(new Set(state.calls.map((call) => call.block))).toEqual(new Set(['center']));
  reveal.show(element, 'nearest');
  expect(state.calls.at(-1)!.block).toBe('nearest');
});

it('desiste se o destino nunca para', () => {
  const { state, element } = line(9000);
  let n = 0;
  element.scrollIntoView = () => void (state.top = 300 + 50 * (n++ % 2));
  new Reveal().show(element, 'center');
  expect(draw()).toBe(120);
  expect(listeners.size).toBe(0);
});

it('desenhar os turnos de cima não tira do lugar o que a pessoa lê', () => {
  vi.stubGlobal('getComputedStyle', () => ({ overflowY: 'auto' }));
  const heights = [48, 48, 48];
  const box = { scrollTop: 100, scrollHeight: 1000, clientHeight: 300, parentElement: null, getBoundingClientRect: () => ({ top: 10 }) };
  const top = (i: number) => 10 - box.scrollTop + heights.slice(0, i).reduce((a, b) => a + b, 0);
  const turns = heights.map((_, i) => ({ getBoundingClientRect: () => ({ top: top(i), bottom: top(i) + heights[i]! }) }));
  const host = { parentElement: box, querySelectorAll: () => turns } as unknown as HTMLElement;
  const before = top(2);
  keepPlace(host, () => heights.splice(0, 2, 120, 90));
  expect([top(2), box.scrollTop]).toEqual([before, 214]);
});
