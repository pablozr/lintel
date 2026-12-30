/// <reference lib="dom" />
import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Appearance } from '../core/appearance';
import { Shader } from './shader';

// Sem DOM: os efeitos ficam de fora e o teste pede o primeiro quadro à mão.
vi.mock('@angular/core', async (original) => ({ ...await original<typeof import('@angular/core')>(), effect: vi.fn() }));

/** Monitor de 60 Hz: o quadro pedido roda na próxima atualização. */
const VSYNC = 1000 / 60;
let requests = 0;

beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
  requests = 0;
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
  return { draw, injector: injector as Injector & { destroy(): void } };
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
