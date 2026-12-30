import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import type { Watch } from '@angular/core/primitives/signals';
import { expect, it, vi } from 'vitest';
import type { StageId } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Appearance } from '../core/appearance';
import { Workspace } from '../core/workspace';
import { MeetingNav } from '../meetings/meeting-nav';
import { Recorder } from '../meetings/recorder';
import { ArtifactPanel } from './artifact-panel';

// Os efeitos rodam de verdade, na ordem em que o painel os cria, mas quando o teste manda (`settle`).
const pending = vi.hoisted(() => new Set<{ run(): void }>());
vi.mock('@angular/core', async (original) => {
  const signals = await import('@angular/core/primitives/signals');
  return {
    ...await original<typeof import('@angular/core')>(),
    effect: (run: () => void) => signals.createWatch(() => run(), (dirty: Watch) => pending.add(dirty), true).notify(),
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

it('a transcrição lida antes não cobre a etapa em que o projeto abre na volta', async () => {
  const nav = new MeetingNav();
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { projects: { documents: async () => [], history: async () => [] } } },
    { provide: Workspace, useValue: { run: (action: () => Promise<void>) => action() } },
    { provide: MeetingNav, useValue: nav },
    ...[Appearance, ElementRef, Recorder].map((provide) => ({ provide, useValue: {} })),
  ] });
  const panel = runInInjectionContext(injector, () => new ArtifactPanel());
  const projectId = signal('A');
  const viewed = signal<StageId>('requisitos');
  Object.assign(panel, { projectId, viewed, revision: signal(0), approver: signal(undefined) });
  await settle();

  nav.open('A', '2026-12-20-1400');
  await settle();
  expect(panel['shown']()).toBe('reunioes');

  for (const id of ['B', 'A']) {
    projectId.set(id);
    await settle();
    expect(panel['shown']()).toBe('requisitos');
  }
});
