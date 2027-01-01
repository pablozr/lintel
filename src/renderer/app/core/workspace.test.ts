import { Injector, runInInjectionContext } from '@angular/core';
import { expect, it, vi } from 'vitest';
import type { ProjectSummary } from '../../../shared/contracts';
import { MeetingNav } from '../meetings/meeting-nav';
import { LINTEL_API } from './api';
import { click } from './last-click';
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
  expect(await ws.approve('p1', 'ata', 'Ana')).toBe('avancar');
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

/** Na tela, um projeto com algo por salvar: cada pergunta espera a resposta do teste. */
function editing() {
  const mounted = setup(true);
  const questions: ((yes: boolean) => void)[] = [];
  mounted.ws.guard = () => new Promise<boolean>((resolve) => questions.push(resolve));
  const say = async (yes: boolean) => {
    questions.at(-1)!(yes);
    await Promise.resolve();
  };
  return { ...mounted, questions, say };
}

const here = { kind: 'projeto', id: 'p1', stage: 'reunioes' };

it.each([
  ['depois do "não"', true],
  ['com a pergunta na tela', false],
])('o projeto que termina de ler %s não passa na frente do último clique', async (_, answeredFirst) => {
  const { ws, answers, questions, say } = editing();
  const first = ws.open('p2');
  ws.show({ kind: 'configuracoes' });
  if (answeredFirst) await say(false);
  answers[0]!.resolve({ ...project, id: 'p2' });
  await first;
  expect(questions).toHaveLength(1);
  if (!answeredFirst) await say(false);
  expect(ws.view()).toEqual(here);
});

it('clicar numa reunião desiste do projeto que ainda está lendo', async () => {
  const { ws, answers } = setup(true);
  const first = ws.open('p2');
  new MeetingNav().open('p1', 'm');
  answers[0]!.resolve({ ...project, id: 'p2' });
  await first;
  expect(ws.view()).toEqual(here);
});

it('desistir de ir para outro projeto não libera a aprovação que a conferência deste barrou', async () => {
  const { ws, answers, approve, say } = editing();
  const check = ws.refresh('p1');
  answers[0]!.reject(new Error('pasta presa'));
  await check;
  const other = ws.open('p2');
  answers[1]!.resolve({ ...project, id: 'p2' });
  await other;
  await say(false);
  expect(ws.verification()).toBe('failed');
  expect(await ws.approve('p1', 'ata', 'Ana')).toBe(false);
  expect(approve).not.toHaveBeenCalled();
});

it('a conferência em curso vale quando se desiste de ir para outro projeto', async () => {
  const { ws, answers, say } = editing();
  const check = ws.refresh('p1');
  const other = ws.open('p2');
  answers[1]!.resolve({ ...project, id: 'p2' });
  await other;
  await say(false);
  answers[0]!.resolve({ ...project, name: 'Conferido' });
  await check;
  expect([ws.openProject()?.name, ws.verification()]).toEqual(['Conferido', null]);
});

it('aprovação que chega depois de um clique em outro projeto não leva a pessoa à etapa seguinte', async () => {
  const { ws } = setup(true);
  const approval = ws.approve('p1', 'ata', 'Ana');
  void ws.open('p2');
  expect(await approval).toBe('aprovada');
});

it('arquivar com algo por salvar pergunta antes de arquivar, e o "não" não arquiva', async () => {
  const { ws, say, questions } = editing();
  const archive = vi.fn(async () => ({ ...project, archived: true }));
  Object.assign((ws as unknown as { api: { projects: object } }).api.projects, { archive });
  const done = ws.archive('p1');
  expect([questions.length, archive.mock.calls.length]).toEqual([1, 0]);
  await say(false);
  await done;
  expect(archive).not.toHaveBeenCalled();
  expect(ws.view()).toEqual(here);
});

it('aprovação gravada depois de um clique diz que foi aprovada, sem pedir para avançar', async () => {
  const { ws, approve } = setup(true);
  let finish!: (project: ProjectSummary) => void;
  approve.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const approval = ws.approve('p1', 'ata', 'Ana');
  click();
  finish(project);
  expect(await approval).toBe('aprovada');
  ws.show({ kind: 'inicio' });
});

it('aprovação gravada depois de um clique relê o projeto, para a barra não pedir aprovação de novo', async () => {
  const { ws, answers, approve } = setup(true);
  let finish!: (project: ProjectSummary) => void;
  approve.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const approval = ws.approve('p1', 'ata', 'Ana');
  click();
  const before = answers.length;
  finish(project);
  await approval;
  expect(answers.length).toBe(before + 1);
  answers.at(-1)!.resolve({ ...project, name: 'Relido' });
  await vi.waitFor(() => expect(ws.openProject()?.name).toBe('Relido'));
  ws.show({ kind: 'inicio' });
});

it('a leitura antiga de um projeto fora da tela não desfaz a mais nova', async () => {
  const { ws, answers } = setup();
  const reads = [ws.refresh('p2'), ws.refresh('p2')];
  answers[1]!.resolve({ ...project, id: 'p2', name: 'Depois da correção' });
  await reads[1];
  answers[0]!.resolve({ ...project, id: 'p2', name: 'Antes da correção' });
  await reads[0];
  expect(ws.projects().find((p) => p.id === 'p2')?.name).toBe('Depois da correção');
});

it('abrir um projeto com uma leitura de antes da correção fica com o que já se sabe dele', async () => {
  const { ws, answers } = setup();
  const opening = ws.open('p2', 'ata');
  const refresh = ws.refresh('p2');
  answers[1]!.resolve({ ...project, id: 'p2', name: 'Depois da correção' });
  await refresh;
  answers[0]!.resolve({ ...project, id: 'p2', name: 'Antes da correção' });
  await opening;
  expect([ws.view().kind, ws.openProject()?.name]).toEqual(['projeto', 'Depois da correção']);
});

it('sair do projeto logo depois de corrigir não joga fora a releitura dele', async () => {
  const { ws, answers } = setup(true);
  const refresh = ws.refresh('p1');
  ws.show({ kind: 'inicio' });
  answers[0]!.resolve({ ...project, name: 'Depois da correção' });
  await refresh;
  expect([ws.projects()[0]!.name, ws.verification()]).toEqual(['Depois da correção', null]);
});

/** A lista é lida do disco no pedido, e o teste decide quando ela chega. */
function listing() {
  const mounted = setup();
  const lists: ((list: ProjectSummary[]) => void)[] = [];
  const created = { ...project, id: 'p3', name: 'Recém-criado' };
  Object.assign((mounted.ws as unknown as { api: { projects: object } }).api, {
    settings: { chooseFolder: async () => 'pasta' },
  });
  Object.assign((mounted.ws as unknown as { api: { projects: object } }).api.projects, {
    list: () => new Promise<ProjectSummary[]>((resolve) => lists.push(resolve)),
    create: async () => created,
  });
  const names = () => mounted.ws.projects().map((p) => p.name);
  return { ...mounted, lists, names };
}

it('a lista pedida antes de uma releitura não volta o projeto relido, mas atualiza os outros', async () => {
  const { ws, answers, lists, names } = listing();
  const load = ws.load();
  const refresh = ws.refresh('p1');
  answers[0]!.resolve({ ...project, name: 'Depois da correção' });
  await refresh;
  lists[0]!([{ ...project, name: 'Antes da correção' }, { ...project, id: 'p2', name: 'Outro' }]);
  await load;
  expect(names()).toEqual(['Depois da correção', 'Outro']);
});

it('a releitura pedida antes da lista não volta o que a lista trouxe', async () => {
  const { ws, answers, lists, names } = listing();
  const refresh = ws.refresh('p1');
  const load = ws.load();
  lists[0]!([{ ...project, name: 'Da lista' }]);
  await load;
  answers[0]!.resolve({ ...project, name: 'Antigo' });
  await refresh;
  expect(names()).toEqual(['Da lista']);
});

it('de duas listas, vale a pedida por último, mesmo que a primeira chegue depois', async () => {
  const { ws, lists, names } = listing();
  const loads = [ws.load(), ws.load()];
  lists[1]!([{ ...project, name: 'Nova' }]);
  await loads[1];
  lists[0]!([{ ...project, name: 'Velha' }, { ...project, id: 'p2', name: 'Já removido' }]);
  await loads[0];
  expect(names()).toEqual(['Nova']);
});

it('o projeto criado enquanto a lista era lida continua nela', async () => {
  const { ws, lists, names } = listing();
  const load = ws.load();
  void ws.createFromFolder();
  await vi.waitFor(() => expect(names()).toContain('Recém-criado'));
  lists[0]!([project]);
  await load;
  expect(names()).toEqual(['Portal', 'Recém-criado']);
});
