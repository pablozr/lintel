import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import type { Watch } from '@angular/core/primitives/signals';
import { afterEach, expect, it, vi } from 'vitest';
import { LINTEL_API } from '../core/api';
import { Appearance } from '../core/appearance';
import { Workspace } from '../core/workspace';
import { MeetingNav } from './meeting-nav';
import { TranscriptView } from './transcript-view';

const pending = vi.hoisted(() => new Set<{ run(): void }>());
vi.mock('@angular/core', async (original) => {
  const signals = await import('@angular/core/primitives/signals');
  return {
    ...await original<typeof import('@angular/core')>(),
    effect: (run: (cleanup: (fn: () => void) => void) => void) =>
      signals.createWatch((cleanup) => run(cleanup), (dirty: Watch) => pending.add(dirty), true).notify(),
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

afterEach(() => void vi.unstubAllGlobals());

function setup() {
  const play = vi.fn(async () => {});
  const pause = vi.fn();
  vi.stubGlobal('Audio', class {
    paused = true;
    play = play;
    pause = pause;
    load = vi.fn();
    removeAttribute = vi.fn();
    addEventListener = vi.fn();
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const nav = new MeetingNav();
  let arrive!: () => void;
  const api = { meetings: {
    summary: () => new Promise((resolve) => (arrive = () => resolve({ audio: ['a'], durationSec: 60 }))),
    transcript: async () => ({ lines: [], notes: [], speakers: [{ id: 'me', label: 'Eu', name: null, suggestion: null, nameable: true }] }),
    waveform: async () => [],
  } };
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: api },
    { provide: Workspace, useValue: { run: (action: () => Promise<void>) => action(), error: signal(null) } },
    { provide: MeetingNav, useValue: nav },
    { provide: Appearance, useValue: { reducedMotion: signal(false) } },
    { provide: ElementRef, useValue: {} },
  ] });
  const view = runInInjectionContext(injector, () => new TranscriptView());
  const active = signal(true);
  Object.assign(view, { active });
  const nameRows = () => (view as unknown as { nameRows: () => unknown }).nameRows();
  return { view, nav, active, play, pause, nameRows, arrive: () => arrive() };
}

it('o trecho citado toca, e para quando a transcrição sai da vista', async () => {
  const { nav, active, play, pause, arrive } = setup();
  nav.open('A', 'm', 5);
  await settle();
  arrive();
  await settle();
  expect(play).toHaveBeenCalledTimes(1);
  active.set(false);
  await settle();
  expect(pause).toHaveBeenCalled();
});

it('a leitura que termina com a transcrição já fora da vista não começa a tocar', async () => {
  const { nav, active, play, arrive } = setup();
  nav.open('A', 'm', 5);
  await settle();
  active.set(false);
  await settle();
  arrive();
  await settle();
  expect(play).not.toHaveBeenCalled();
});

it('só para ler, a transcrição não pede o nome de quem falou', async () => {
  const { view, nav, nameRows, arrive } = setup();
  nav.open('A', 'm', 5);
  await settle();
  arrive();
  await settle();
  expect(nameRows()).not.toBeNull();
  Object.assign(view, { readOnly: signal(true) });
  nav.open('A', 'n', 5);
  await settle();
  arrive();
  await settle();
  expect(nameRows()).toBeNull();
});
