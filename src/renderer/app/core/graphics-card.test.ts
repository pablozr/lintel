import { Injector, runInInjectionContext } from '@angular/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GraphicsCardStatus, LintelApi } from '../../../shared/contracts';
import { LINTEL_API } from './api';
import { GraphicsCard } from './graphics-card';
import { Workspace } from './workspace';

const stored = new Map<string, string>();
beforeEach(() => {
  vi.useFakeTimers();
  stored.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v) });
});
afterEach(() => vi.useRealTimers());

const status = (state: GraphicsCardStatus['state'], rest: Partial<GraphicsCardStatus> = {}): GraphicsCardStatus => ({
  state,
  name: null,
  downloadBytes: 0,
  progress: 0,
  error: null,
  ...rest,
});

async function setup(first: GraphicsCardStatus) {
  const main = { status: first, setGpu: vi.fn(async () => ({})) };
  const api = {
    meetings: { graphicsCard: async () => main.status, enableGraphicsCard: async () => (main.status = status('baixando')) },
    settings: { setGpu: main.setGpu },
  } as unknown as LintelApi;
  const provide = { provide: LINTEL_API, useValue: api };
  const ws = runInInjectionContext(Injector.create({ providers: [provide] }), () => new Workspace());
  const create = () => runInInjectionContext(Injector.create({ providers: [provide, { provide: Workspace, useValue: ws }] }), () => new GraphicsCard());
  const card = create();
  await card.load();
  return { main, card, create };
}

const offer = status('oferta', { name: 'RTX 3060', downloadBytes: 1_257_617_607 });

it('um clique liga, acompanha o download e some no fim', async () => {
  const { main, card } = await setup(offer);
  expect(card.offerVisible()).toBe(true);
  expect(card.size()).toBe('1,3 GB');
  await card.enable();
  main.status = status('baixando', { progress: 0.5 });
  await vi.advanceTimersByTimeAsync(600);
  expect([card.offerVisible(), card.percent(), card.enabled()]).toEqual([true, 50, true]);
  main.status = status('ligada');
  await vi.advanceTimersByTimeAsync(600);
  expect([card.offerVisible(), card.enabled()]).toEqual([false, true]);
});

it('uma falha aparece para quem clicou, com chance de tentar de novo', async () => {
  const { main, card } = await setup(offer);
  await card.enable();
  main.status = status('falhou', { error: 'A conexão caiu.' });
  await vi.advanceTimersByTimeAsync(600);
  expect(card.offerVisible()).toBe(true);
  await card.enable();
  expect(card.status()?.state).toBe('baixando');
});

it('"Agora não" vale também na próxima abertura', async () => {
  const { card, create } = await setup(offer);
  card.dismiss();
  expect(card.offerVisible()).toBe(false);
  const reopened = create();
  await reopened.load();
  expect(reopened.offerVisible()).toBe(false);
});

it('desligar nas configurações não traz a oferta de volta', async () => {
  const { main, card } = await setup(status('ligada'));
  main.status = offer;
  await card.disable();
  expect(main.setGpu).toHaveBeenCalledWith(false);
  expect([card.enabled(), card.offerVisible()]).toEqual([false, false]);
});
