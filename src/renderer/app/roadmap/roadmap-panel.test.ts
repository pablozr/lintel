import '@angular/compiler';
import { Injector, runInInjectionContext, signal } from '@angular/core';
import type { Watch } from '@angular/core/primitives/signals';
import { expect, it, vi } from 'vitest';
import type { RoadmapView } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Workspace } from '../core/workspace';
import { RoadmapPanel } from './roadmap-panel';

const pending = vi.hoisted(() => new Set<{ run(): void }>());
vi.mock('@angular/core', async (original) => {
  const signals = await import('@angular/core/primitives/signals');
  return {
    ...await original<typeof import('@angular/core')>(),
    effect: (run: () => void) => signals.createWatch(() => run(), (dirty: Watch) => pending.add(dirty), true).notify(),
  };
});

async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    const due = [...pending];
    pending.clear();
    due.forEach((watch) => watch.run());
    await Promise.resolve();
  }
}

async function panel(phases: number, adrs: number) {
  const view = { phases: Array.from({ length: phases }, (_, i) => ({ number: i + 1 })), adrs: Array.from({ length: adrs }, () => ({})) };
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { artifacts: { roadmap: async () => view as unknown as RoadmapView } } },
    { provide: Workspace, useValue: { run: (action: () => Promise<void>) => action() } },
  ] });
  const component = runInInjectionContext(injector, () => new RoadmapPanel());
  const shown = signal(true);
  const projectId = signal('A');
  Object.assign(component, { projectId, shown, revision: signal(0) });
  await settle();
  return { component, shown, projectId };
}

it('só há o que entregar quando há fases: uma ou várias, nunca só com ADRs', async () => {
  expect((await panel(1, 0)).component.hasPhases()).toBe(true);
  expect((await panel(3, 2)).component.hasPhases()).toBe(true);
  expect((await panel(0, 2)).component.hasPhases()).toBe(false);
});

it('as issues só aparecem quando pedidas, e o pedido vence ao abrir um documento ou outro projeto', async () => {
  const { component, shown, projectId } = await panel(2, 0);
  expect(component['issuesAsked']()).toBe(0);

  component.showIssues();
  component.showIssues();
  expect(component['issuesAsked']()).toBe(2);

  shown.set(false);
  await settle();
  expect(component['issuesAsked']()).toBe(0);

  shown.set(true);
  await settle();
  component.showIssues();
  projectId.set('B');
  await settle();
  expect(component['issuesAsked']()).toBe(0);
});
