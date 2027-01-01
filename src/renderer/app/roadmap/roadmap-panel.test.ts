import '@angular/compiler';
import { Injector, runInInjectionContext, signal } from '@angular/core';
import type { Watch } from '@angular/core/primitives/signals';
import { expect, it, vi } from 'vitest';
import type { IssueExportStart, RoadmapPhase, RoadmapView } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Workspace } from '../core/workspace';
import { IssuesPanel } from './issues-panel';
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

it('pedir as issues depois de uma leitura que falhou tenta de novo ou avisa: o clique não fica mudo', async () => {
  const ready: IssueExportStart = { approved: null, repository: null };
  const startIssueExport = vi.fn(async () => ready).mockRejectedValueOnce(new Error('EBUSY'));
  const error = signal<string | null>(null);
  const run = async (action: () => Promise<void>) => {
    error.set(null);
    await action().catch((e: Error) => error.set(e.message));
  };
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { artifacts: { startIssueExport } } },
    { provide: Workspace, useValue: { run, error } },
  ] });
  const component = runInInjectionContext(injector, () => new IssuesPanel());
  const asked = signal(0);
  Object.assign(component, { projectId: signal('A'), revision: signal(0), asked, box: () => undefined });
  await settle();
  // A pessoa fecha o aviso da leitura e só depois abre o menu "Entregar".
  error.set(null);
  asked.set(1);
  await settle();
  expect(component['start']() ?? error()).not.toBeNull();
});

it('uma versão nova durante a montagem do pacote não a interrompe', async () => {
  const { component } = await panel(2, 0);
  const diagram = {};
  Object.assign(component, { api: { artifacts: {
    architecture: async () => ({ diagram, positions: {} }),
    roadmap: async () => ({ phases: [{ number: 1 }], adrs: [] }),
  } } });
  await component.pack();
  (component.revision as unknown as { set(n: number): void }).set(1);
  await settle();
  expect([component['view']()?.phases.length, component['packing'](), component.busy()]).toEqual([1, diagram, true]);
});

it('o objetivo com várias linhas e crase é lido como markdown, e o link dele leva ao arquivo do projeto', async () => {
  const { component } = await panel(1, 0);
  component['view'].set({
    phases: [{ goal: 'Grava em `pedidos`.\n\n- Um\n- Dois\n', path: 'roadmap/fase-1-x.md' }],
    adrs: [{ path: 'adr/0001-y.md' }],
  } as unknown as RoadmapView);
  expect(component['goals']()).toEqual([[
    { kind: 'paragraph', inline: [{ kind: 'text', text: 'Grava em ' }, { kind: 'code', text: 'pedidos' }, { kind: 'text', text: '.' }] },
    { kind: 'list', ordered: false, items: [[{ kind: 'text', text: 'Um' }], [{ kind: 'text', text: 'Dois' }]] },
  ]]);
  expect(['../adr/0001-y.md', 'fase-1-x.md', 'nada.md'].map(component['resolve'])).toEqual(['adr/0001-y.md', 'roadmap/fase-1-x.md', null]);
});

it('diz o que pode começar já, e não repete a tarefa que o YAML repete', async () => {
  const { component } = await panel(2, 0);
  const phase = (number: number, dependsOn: number[]) => ({ number, dependsOn, waves: [[{}]] }) as unknown as RoadmapPhase;
  const phases = [phase(1, []), phase(2, [1, 1])];
  expect(phases.map((p) => component['about'](p, phases))).toEqual(['1 tarefa · pode começar já · libera a 2', '1 tarefa · depois da 1']);
  expect(component['after'](['T-01', 'T-02', 'T-01'])).toBe('T-01, T-02');
});
