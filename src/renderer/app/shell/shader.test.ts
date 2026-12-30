/// <reference lib="dom" />
import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Appearance } from '../core/appearance';
import { Shader } from './shader';

// Sem DOM: os efeitos ficam de fora e o teste pede o primeiro quadro à mão.
vi.mock('@angular/core', async (original) => ({ ...await original<typeof import('@angular/core')>(), effect: vi.fn() }));

/** Monitor de 60 Hz: o quadro pedido roda na próxima atualização. */
let VSYNC = 1000 / 60;
let requests = 0;

beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
  requests = 0;
  VSYNC = 1000 / 60;
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    requests++;
    const next = (Math.floor(Date.now() / VSYNC) + 1) * VSYNC;
    return setTimeout(() => callback(next), next - Date.now());
  });
  vi.stubGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(focused: boolean) {
  const look = { focused: signal(focused), reducedMotion: signal(false), dark: signal(false) };
  const injector = Injector.create({ providers: [
    { provide: Appearance, useValue: look },
    { provide: ElementRef, useValue: { nativeElement: { clientWidth: 100, clientHeight: 50 } } },
  ] });
  const shader = runInInjectionContext(injector, () => new Shader());
  const draw = vi.fn();
  const gl = { viewport: vi.fn(), uniform2f: vi.fn(), uniform1f: vi.fn(), drawArrays: draw, TRIANGLES: 4 };
  Object.assign(shader, { canvas: () => ({ nativeElement: {} }), gl: { gl, uniform: () => null } });
  shader['schedule']();
  return { shader, look, draw, injector: injector as Injector & { destroy(): void } };
}

it('rodando, desenha 20 vezes por segundo pedindo um quadro por desenho, e para ao destruir', async () => {
  const { draw, injector } = setup(true);
  await vi.advanceTimersByTimeAsync(1000);
  expect(draw.mock.calls.length).toBeGreaterThanOrEqual(19);
  expect(draw.mock.calls.length).toBeLessThanOrEqual(21);
  expect(requests - draw.mock.calls.length).toBeLessThanOrEqual(1);
  injector.destroy();
  expect(vi.getTimerCount()).toBe(0);
});

it('pausado, desenha um quadro e não agenda mais nada', async () => {
  const { draw } = setup(false);
  await vi.advanceTimersByTimeAsync(1000);
  expect(draw).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});

it('vários pedidos seguidos deixam um laço só', async () => {
  const { shader, draw, injector } = setup(true);
  for (let i = 0; i < 30; i++) {
    shader['schedule']();
    // Cai ora com o quadro pedido, ora com o timer dormindo.
    await vi.advanceTimersByTimeAsync(7);
  }
  draw.mockClear();
  await vi.advanceTimersByTimeAsync(1000);
  expect(draw.mock.calls.length).toBeLessThanOrEqual(21);
  expect(vi.getTimerCount()).toBe(1);
  injector.destroy();
  expect(vi.getTimerCount()).toBe(0);
});

it('fora da tela para de vez, e volta a animar ao reaparecer', async () => {
  const { shader, draw } = setup(true);
  await vi.advanceTimersByTimeAsync(200);
  shader['visible'] = false;
  shader['schedule']();
  await vi.advanceTimersByTimeAsync(100);
  draw.mockClear();
  await vi.advanceTimersByTimeAsync(1000);
  expect(draw).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
  shader['visible'] = true;
  shader['schedule']();
  await vi.advanceTimersByTimeAsync(1000);
  expect(draw.mock.calls.length).toBeGreaterThanOrEqual(19);
});

it.each(['focused', 'reducedMotion'] as const)('mudar %s com o timer dormindo desenha um último quadro e para', async (what) => {
  const { shader, look, draw } = setup(true);
  await vi.advanceTimersByTimeAsync(210);
  draw.mockClear();
  look[what].set(what === 'reducedMotion');
  shader['schedule']();
  await vi.advanceTimersByTimeAsync(1000);
  expect(draw).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});

it.each([75, 120, 144])('num monitor de %i Hz também não passa de 20 desenhos por segundo', async (hz) => {
  VSYNC = 1000 / hz;
  const { draw } = setup(true);
  await vi.advanceTimersByTimeAsync(5000);
  expect(draw.mock.calls.length / 5).toBeLessThanOrEqual(21);
});
