import { Injector, runInInjectionContext } from '@angular/core';
import { expect, it, vi } from 'vitest';
import type { ProjectSummary } from '../../../shared/contracts';
import { LINTEL_API } from './api';
import { Workspace } from './workspace';

const project: ProjectSummary = {
  id: 'p1', name: 'Portal', dir: 'portal', createdAt: '', archived: false,
  stages: [{ id: 'ata', label: 'Ata', status: 'aprovada' }, { id: 'requisitos', label: 'Requisitos', status: 'nao-iniciada' }],
};

/** O teste decide a ordem das respostas, inclusive as que falham ou nunca chegam. */
function setup(opened = false) {
  const answers: { resolve: (p: ProjectSummary) => void; reject: (error: Error) => void }[] = [];
  const open = () => new Promise<ProjectSummary>((resolve, reject) => answers.push({ resolve, reject }));
  const approve = vi.fn(async () => project);
  const injector = Injector.create({ providers: [{ provide: LINTEL_API, useValue: { projects: { open, approve } } }] });
  const ws = runInInjectionContext(injector, () => new Workspace());
  ws.projects.set([project, { ...project, id: 'p2' }]);
  if (opened) ws.show({ kind: 'projeto', id: 'p1', stage: 'reunioes' });
  return { ws, answers, approve };
}

it('em dois cliques rápidos, vale a última etapa, mesmo que a primeira responda depois', async () => {
  const { ws, answers } = setup();
  const clicks = [ws.open('p1', 'ata'), ws.open('p1', 'reunioes')];
  answers[1]!.resolve(project);
  answers[0]!.resolve({ ...project, name: 'Antigo' });
  await Promise.all(clicks);
  expect(ws.view()).toEqual({ kind: 'projeto', id: 'p1', stage: 'reunioes' });
  expect(ws.openProject()).toBe(project);
});

it('sem etapa pedida, o projeto abre na que falta, e não na última vista', async () => {
  const { ws, answers } = setup();
  const click = ws.open('p1');
  answers[0]!.resolve(project);
  await click;
  expect(ws.view()).toEqual({ kind: 'projeto', id: 'p1', stage: 'requisitos' });
});

it('a resposta atrasada não tira a pessoa das configurações', async () => {
  const { ws, answers } = setup();
  const click = ws.open('p1', 'ata');
  ws.show({ kind: 'configuracoes' });
  answers[0]!.resolve(project);
  await click;
  expect(ws.view()).toEqual({ kind: 'configuracoes' });
});

it('seleciona já, mas só libera a aprovação depois de conferir a pasta e as tags', async () => {
  const { ws, answers, approve } = setup(true);
  await ws.open('p1', 'ata');
  expect(ws.view()).toEqual({ kind: 'projeto', id: 'p1', stage: 'ata' });
  expect(ws.verification()).toBe('checking');
  expect(await ws.approve('p1', 'ata', 'Ana')).toBe(false);
  expect(approve).not.toHaveBeenCalled();
  const external: ProjectSummary = { ...project, name: 'Novo', stages: [{ id: 'ata', label: 'Ata', status: 'desatualizada' }] };
  answers[0]!.resolve(external);
  await Promise.resolve();
  expect(ws.openProject()).toBe(external);
  expect(ws.verification()).toBeNull();
  expect(await ws.approve('p1', 'ata', 'Ana')).toBe(true);
});

it('com uma chamada sem resposta, cem cliques selecionam a última etapa e deixam só uma releitura pendente', async () => {
  const { ws, answers } = setup(true);
  for (let i = 0; i < 100; i++) await ws.open('p1', i % 2 ? 'ata' : 'requisitos');
  expect(ws.view()).toEqual({ kind: 'projeto', id: 'p1', stage: 'ata' });
  expect(answers).toHaveLength(1);
  answers[0]!.reject(new Error('antigo'));
  await vi.waitFor(() => expect(answers).toHaveLength(2));
  expect(ws.error()).toBeNull();
  answers[1]!.resolve({ ...project, name: 'Atual' });
  await Promise.resolve();
  expect(ws.openProject()?.name).toBe('Atual');
});

it('erro da leitura atual mantém a etapa, fecha o portão e permite tentar de novo', async () => {
  const { ws, answers } = setup(true);
  await ws.open('p1', 'ata');
  answers[0]!.reject(new Error('pasta ausente'));
  await Promise.resolve();
  expect(ws.error()).toContain('pasta ausente');
  expect(ws.verification()).toBe('failed');
  expect(await ws.approve('p1', 'ata', 'Ana')).toBe(false);
  const retry = ws.refresh('p1');
  answers[1]!.resolve(project);
  await retry;
  expect(ws.error()).toBeNull();
  expect(ws.verification()).toBeNull();
});

it('uma atualização explícita prevalece sobre a leitura de fundo ainda em voo', async () => {
  const { ws, answers } = setup(true);
  await ws.open('p1', 'ata');
  const refresh = ws.refresh('p1');
  answers[1]!.resolve({ ...project, name: 'Atual' });
  await refresh;
  answers[0]!.resolve(project);
  await Promise.resolve();
  expect(ws.openProject()?.name).toBe('Atual');
});

it('depois de duas leituras travadas, uma tentativa manual bem-sucedida recupera as próximas trocas', async () => {
  vi.useFakeTimers();
  try {
    const { ws, answers } = setup(true);
    await ws.open('p1', 'ata');
    await ws.open('p1', 'requisitos');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(answers).toHaveLength(1);
    expect(ws.verification()).toBe('slow');
    await ws.open('p1', 'ata');
    expect(answers).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(60_000);
    await ws.open('p1', 'requisitos');
    expect(answers).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(15_000);
    const retry = ws.refresh('p1');
    answers[2]!.resolve(project);
    await retry;
    expect(ws.verification()).toBeNull();
    await ws.open('p1', 'ata');
    expect(answers).toHaveLength(4);
    answers[0]!.resolve({ ...project, name: 'Antigo' });
    answers[1]!.reject(new Error('antigo'));
    await vi.advanceTimersByTimeAsync(0);
    expect(ws.openProject()).toBe(project);
    expect(ws.error()).toBeNull();
    expect(ws.verification()).toBe('checking');
    answers[3]!.resolve(project);
    await vi.advanceTimersByTimeAsync(0);
    expect(ws.verification()).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it('a aprovação anterior não libera a nova etapa com dados antigos', async () => {
  const { ws, answers, approve } = setup(true);
  let finish!: (project: ProjectSummary) => void;
  approve.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const approval = ws.approve('p1', 'ata', 'Ana');
  await ws.open('p1', 'requisitos');
  finish({ ...project, name: 'Antigo' });
  await approval;
  expect(ws.openProject()).toBe(project);
  expect(ws.verification()).toBe('checking');
  expect(await ws.approve('p1', 'requisitos', 'Ana')).toBe(false);
  answers[0]!.resolve(project);
  await vi.waitFor(() => expect(answers).toHaveLength(2));
  answers[1]!.resolve({ ...project, name: 'Atual' });
  await Promise.resolve();
  expect(ws.openProject()?.name).toBe('Atual');
  expect(ws.verification()).toBeNull();
});

it('erro de aprovação atrasado não aparece na etapa nova', async () => {
  const { ws, approve } = setup(true);
  approve.mockRejectedValueOnce(new Error('antigo'));
  const approval = ws.approve('p1', 'ata', 'Ana');
  await ws.open('p1', 'requisitos');
  expect(await approval).toBe(false);
  expect(ws.error()).toBeNull();
  expect(ws.verification()).toBe('checking');
  ws.show({ kind: 'inicio' });
});

it('reabrir o projeto não pode liberar aprovação durante uma conferência mais recente', async () => {
  const { ws, answers } = setup(true);
  const reopen = ws.open('p1');
  expect(await ws.approve('p1', 'ata', 'Ana')).toBe(false);
  const refresh = ws.refresh('p1');
  answers[0]!.resolve({ ...project, name: 'Antigo' });
  await reopen;
  expect(ws.openProject()).toBe(project);
  expect(ws.verification()).toBe('checking');
  answers[1]!.reject(new Error('sem pasta'));
  await refresh;
  expect(ws.verification()).toBe('failed');
  expect(await ws.approve('p1', 'ata', 'Ana')).toBe(false);
});

it('sem etapa explícita, recalcula a etapa atual, e outro projeto também espera a leitura', async () => {
  const { ws, answers } = setup(true);
  const reopen = ws.open('p1');
  expect(ws.view()).toMatchObject({ stage: 'reunioes' });
  answers[0]!.resolve(project);
  await reopen;
  expect(ws.view()).toMatchObject({ stage: 'requisitos' });
  await ws.open('p1', 'ata');
  const next = ws.open('p2', 'ata');
  expect(ws.view()).toMatchObject({ id: 'p1' });
  answers[2]!.resolve({ ...project, id: 'p2' });
  await next;
  answers[1]!.reject(new Error('erro antigo'));
  await Promise.resolve();
  expect(ws.error()).toBeNull();
  expect(ws.view()).toMatchObject({ id: 'p2' });
});
