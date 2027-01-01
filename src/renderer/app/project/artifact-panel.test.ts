import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import type { Watch } from '@angular/core/primitives/signals';
import { expect, it, vi } from 'vitest';
import type { StageId, StageVersion } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Appearance } from '../core/appearance';
import { Workspace } from '../core/workspace';
import { MeetingNav } from '../meetings/meeting-nav';
import { Recorder } from '../meetings/recorder';
import { RoadmapPanel } from '../roadmap/roadmap-panel';
import { ArtifactPanel } from './artifact-panel';

// Os efeitos rodam de verdade, na ordem em que o painel os cria, mas quando o teste manda (`settle`).
const pending = vi.hoisted(() => new Set<{ run(): void }>());
// O que espera a tela ser desenhada só roda no teste que chama `paint`.
const afterPaint = vi.hoisted(() => [] as (() => void)[]);
const paint = () => afterPaint.splice(0).forEach((run) => run());
vi.mock('@angular/core', async (original) => {
  const signals = await import('@angular/core/primitives/signals');
  return {
    ...await original<typeof import('@angular/core')>(),
    afterNextRender: (run: () => void) => afterPaint.push(run),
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

it('um trecho pedido em outra etapa não tira o documento da tela; na Reunião, a transcrição é o documento', async () => {
  const nav = new MeetingNav();
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { projects: { documents: async () => [{ path: 'r.md', content: '# R' }], history: async () => [] } } },
    { provide: Workspace, useValue: { run: (action: () => Promise<void>) => action() } },
    { provide: MeetingNav, useValue: nav },
    ...[Appearance, ElementRef, Recorder].map((provide) => ({ provide, useValue: {} })),
  ] });
  const panel = runInInjectionContext(injector, () => new ArtifactPanel());
  const viewed = signal<StageId>('requisitos');
  Object.assign(panel, { projectId: signal('A'), viewed, revision: signal(0), approver: signal(undefined) });
  await settle();

  nav.open('A', '2026-12-20-1400');
  await settle();
  expect([panel['viewed'](), panel['reading'](), panel['doc']()?.title]).toEqual(['requisitos', null, 'R']);

  viewed.set('reunioes');
  await settle();
  expect(panel['reading']()?.meetingId).toBe('2026-12-20-1400');
});

it('comentar abre só o comentário do bloco, e comentar de novo reabre o mesmo sem duplicar nem perder o texto', async () => {
  const { panel } = restoring();
  Object.assign(panel['api'].projects, { documents: async () => [{ path: 'r.md', content: '# R\n\nUm.\n\nDois.' }] });
  await settle();
  panel['addComment'](0);
  panel['setNote'](panel['review']()[0]!, 'Falta o prazo.');
  panel['addComment'](1);
  expect([panel['review']().length, panel['openComment']()]).toEqual([2, 'r.md#1']);
  panel['addComment'](0);
  expect(panel['openComment']()).toBe('r.md#0');
  expect(panel['review']().map((c) => c.note)).toEqual(['Falta o prazo.', '']);
});

function restoring() {
  const projects = {
    documents: vi.fn(async (_id: string, stage: StageId) => [{ path: 'r.md', content: `# ${stage}` }]),
    history: vi.fn(async (_id: string, stage: StageId) => [{ hash: `${stage}-b` }, { hash: `${stage}-a` }]),
    restore: vi.fn(async (_id: string, stage: StageId) => [{ hash: `${stage}-c` }, { hash: `${stage}-b` }, { hash: `${stage}-a` }]),
  };
  const errors: string[] = [];
  const run = async (action: () => Promise<void>) => action().then(() => true, (e: Error) => (errors.push(e.message), false));
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { projects } },
    { provide: Workspace, useValue: { run, refresh: vi.fn(async () => {}), error: signal(null) } },
    { provide: MeetingNav, useValue: { reading: signal(null) } },
    ...[Appearance, ElementRef, Recorder].map((provide) => ({ provide, useValue: {} })),
  ] });
  const panel = runInInjectionContext(injector, () => new ArtifactPanel());
  Object.assign(panel, { projectId: signal('A'), viewed: signal<StageId>('requisitos'), revision: signal(0) });
  const version = (hash: string) => ({ hash }) as StageVersion;
  return { panel, projects, errors, version };
}

it('restaurar atualiza o documento e a lista; o segundo clique não grava outra vez', async () => {
  const { panel, projects, version } = restoring();
  await settle();
  projects.documents.mockResolvedValue([{ path: 'r.md', content: '# Depois' }]);
  await Promise.all([panel.restore(version('requisitos-a')), panel.restore(version('requisitos-a'))]);
  expect(projects.restore).toHaveBeenCalledTimes(1);
  expect([panel['doc']()?.title, panel.versions().length, panel.busy()]).toEqual(['Depois', 3, false]);
});

it('restaurar que falha avisa em português e não muda o documento', async () => {
  const { panel, projects, errors, version } = restoring();
  await settle();
  projects.restore.mockRejectedValue(new Error('fatal: pathspec'));
  await panel.restore(version('requisitos-a'));
  expect(errors[0]).toMatch(/^Não deu para voltar a esta versão\./);
  expect([panel['doc']()?.title, panel.versions().length, panel.busy()]).toEqual(['requisitos', 2, false]);
});

it('o erro de restaurar fica na tela: a releitura do projeto não o apaga', async () => {
  const { panel, projects, version } = restoring();
  const project = { id: 'A', stages: [] };
  const api = { projects: { ...projects, open: vi.fn(async () => project) } };
  const ws = runInInjectionContext(
    Injector.create({ providers: [{ provide: LINTEL_API, useValue: api }] }),
    () => new Workspace(),
  );
  ws.projects.set([project] as never);
  ws.view.set({ kind: 'projeto', id: 'A', stage: 'requisitos' });
  Object.assign(panel, { ws });
  await settle();
  projects.restore.mockRejectedValueOnce(new Error('fatal: pathspec'));
  await panel.restore(version('requisitos-a'));
  expect(ws.error()).toMatch(/^Não deu para voltar a esta versão\./);
  await panel.restore(version('requisitos-a'));
  expect(ws.error()).toBeNull();
  // A versão foi gravada e só a leitura falhou: a lista e a situação da etapa são as novas, e o aviso não nega a gravação.
  api.projects.open.mockClear();
  panel.versions.set([]);
  projects.documents.mockRejectedValueOnce(new Error('EBUSY'));
  await panel.restore(version('requisitos-a'));
  expect(ws.error()).toMatch(/^A versão voltou, mas não deu para reler o documento\./);
  expect([panel.versions().length, panel.busy(), panel.restored()]).toEqual([3, false, true]);
  expect(api.projects.open).toHaveBeenCalledWith('A');
  // A releitura do projeto também falha: o aviso que importa é o da restauração.
  api.projects.open.mockRejectedValueOnce(new Error('fatal: not a git repository'));
  projects.restore.mockRejectedValueOnce(new Error('fatal: pathspec'));
  await panel.restore(version('requisitos-a'));
  expect(ws.error()).toMatch(/^Não deu para voltar a esta versão\./);
  expect(panel.restored()).toBe(false);
});

it('a Arquitetura abre no Diagrama, e volta a ele ao trocar de etapa ou de projeto', async () => {
  const { panel } = restoring();
  const viewed = signal<StageId>('arquitetura');
  const projectId = signal('A');
  Object.assign(panel, { projectId, viewed });
  expect(panel['archView']()).toBe('diagrama');
  panel['archView'].set('texto');
  viewed.set('requisitos');
  viewed.set('arquitetura');
  expect(panel['archView']()).toBe('diagrama');
  panel['archView'].set('decisoes');
  projectId.set('B');
  expect(panel['archView']()).toBe('diagrama');
});

async function roadmapStage(paths: string[]) {
  const exportPdf = vi.fn(async () => null);
  const { panel, projects } = restoring();
  projects.documents.mockResolvedValue(paths.map((path) => ({ path, content: `# ${path}` })));
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { artifacts: { roadmap: async () => ({ phases: [{ number: 1 }], adrs: [] }) } } },
    { provide: Workspace, useValue: { run: (action: () => Promise<void>) => action() } },
  ] });
  const roadmap = runInInjectionContext(injector, () => new RoadmapPanel());
  // As mesmas ligações do template: o Roadmap fica montado e só a visão geral o mostra.
  Object.assign(panel, { viewed: signal<StageId>('roadmap'), roadmap: () => roadmap, api: { projects, artifacts: { exportPdf } } });
  Object.assign(roadmap, { projectId: signal('A'), revision: panel.versions, shown: panel['overview'] });
  await settle();
  return { panel, roadmap, exportPdf };
}

it('pedir as issues com uma fase aberta volta à visão geral e não perde o pedido', async () => {
  const { panel, roadmap } = await roadmapStage(['README.md', 'fase-1-x.md']);
  panel['selected'].set('fase-1-x.md');
  await settle();
  expect(panel['overview']()).toBe(false);
  panel['showIssues']();
  await settle();
  expect([panel['overview'](), roadmap['issuesAsked']()]).toEqual([true, 1]);
});

it('abrir um documento por botão ou link leva o foco ao título; o seletor e a releitura não mexem nele', async () => {
  const { panel } = await roadmapStage(['README.md', 'fase-1-x.md', 'adr/0001-y.md']);
  const focus = vi.fn();
  afterPaint.length = 0;
  Object.assign(panel, { host: { nativeElement: { querySelectorAll: () => [] } }, heading: () => ({ nativeElement: { focus } }) });
  panel['openFile']('roadmap/fase-1-x.md');
  paint();
  expect([panel['doc']()?.path, focus.mock.calls.length]).toEqual(['fase-1-x.md', 1]);
  panel['openDocument']('adr/0001-y.md');
  paint();
  expect(focus).toHaveBeenCalledTimes(2);

  panel['selected'].set('fase-1-x.md');
  panel['reload']();
  await settle();
  paint();
  expect(focus).toHaveBeenCalledTimes(2);
});

it('o PDF da visão geral é o índice; sem ele, não sai outro documento no lugar', async () => {
  const whole = await roadmapStage(['fase-1-x.md', 'README.md']);
  await whole.panel['exportPdf'](whole.panel['pdfPath']());
  expect(whole.exportPdf).toHaveBeenCalledWith('A', 'roadmap', 'README.md');

  const { panel, exportPdf } = await roadmapStage(['fase-1-x.md', 'adr/0001-y.md']);
  expect(panel['overview']()).toBe(true);
  await panel['exportPdf'](panel['pdfPath']());
  expect(exportPdf).not.toHaveBeenCalledWith('A', 'roadmap', 'fase-1-x.md');
});

it('perguntar pelos requisitos antes de o painel receber o projeto não quebra a tela em volta', async () => {
  const { panel } = restoring();
  const inputs = { projectId: panel.projectId, viewed: panel.viewed };
  const early = () => { throw new Error('NG0950'); };
  Object.assign(panel, { projectId: early, viewed: early });
  expect(panel.requirements()).toBeNull();

  Object.assign(panel, inputs);
  panel.ngOnInit();
  await settle();
  expect(panel.requirements()).not.toBeNull();
});

it('aprovar avisa a tela uma vez, mesmo com Enter repetido; recusado, não avisa', async () => {
  const { panel } = restoring();
  const approve = vi.fn(async (): Promise<'avancar' | false> => 'avancar');
  Object.assign(panel['ws'], { approve });
  const approved: StageId[] = [];
  panel.approved.subscribe((stage) => approved.push(stage));
  await Promise.all([panel['approve']('Ana'), panel['approve']('Ana'), panel['approve']('Ana')]);
  expect(approve).toHaveBeenCalledTimes(1);
  expect(approved).toEqual(['requisitos']);

  approve.mockResolvedValue(false);
  await panel['approve']('Ana');
  expect(approved).toHaveLength(1);
});

it('aprovada depois de a pessoa ir a outro lugar: fecha o campo e relê, sem avançar', async () => {
  const { panel } = restoring();
  Object.assign(panel['ws'], { approve: vi.fn(async () => 'aprovada') });
  const reload = vi.fn();
  Object.assign(panel, { reload });
  const approved: StageId[] = [];
  panel.approved.subscribe((stage) => approved.push(stage));
  panel['approving'].set(true);
  await panel['approve']('Ana');
  expect([panel['approving'](), reload.mock.calls.length, approved]).toEqual([false, 1, []]);
});

it('aprovada depois de a pessoa ir a outro projeto: não mexe no campo nem relê o de lá', async () => {
  const { panel } = restoring();
  let finish!: (done: 'aprovada') => void;
  Object.assign(panel['ws'], { approve: () => new Promise((resolve) => (finish = resolve)) });
  const reload = vi.fn();
  Object.assign(panel, { reload });
  const pending = panel['approve']('Ana');
  Object.assign(panel, { projectId: () => 'outro' });
  panel['approving'].set(true);
  finish('aprovada');
  await pending;
  expect([panel['approving'](), reload.mock.calls.length, panel['busy']()]).toEqual([true, 0, false]);
});
