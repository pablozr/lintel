import { Injector, runInInjectionContext } from '@angular/core';
import { beforeEach, expect, it, vi } from 'vitest';
import { EXAMPLE_PROJECT, type LintelApi, type ProjectSummary, type ProviderStatus, type VoiceModels, type WorkflowSettings } from '../../../shared/contracts';
import { LINTEL_API } from './api';
import { downloadSize, FirstSteps, suggestedProvider, terminalSteps } from './first-steps';
import { Workspace } from './workspace';

const stored = new Map<string, string>();
beforeEach(() => {
  stored.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v) });
});

const provider = (id: ProviderStatus['id'], installed: boolean, loggedIn: boolean) =>
  ({
    id,
    installed,
    loggedIn,
    commands: ['Instalar', 'Entrar', 'Chave'].map((label) => ({ label, command: `${label} ${id}` })),
  }) as unknown as ProviderStatus;
const project = (id: string, name = id) => ({ id, name, stages: [], archived: false }) as unknown as ProjectSummary;
const models = (state: VoiceModels['state'], progress = 0): VoiceModels => ({ state, missingBytes: 9e8, progress, error: null });

/** O main falso: guarda projetos, provedores e modelos, e o teste os muda no meio. */
async function setup(start: { providers: ProviderStatus[]; projects?: ProjectSummary[]; models?: VoiceModels }) {
  const main = {
    providers: start.providers,
    projects: start.projects ?? [],
    models: start.models ?? models('faltam'),
    settings: { defaultProvider: 'claude', stageProviders: {} } as WorkflowSettings,
    examples: [] as string[],
  };
  const api = {
    projects: {
      list: async () => main.projects,
      open: async (id: string) => main.projects.find((p) => p.id === id),
      create: async ({ name }: { name: string }) => {
        const created = project('novo', name);
        main.projects = [...main.projects, created];
        return created;
      },
    },
    meetings: {
      models: async () => main.models,
      downloadModels: async () => (main.models = models('baixando')),
      addExample: async (id: string) => main.examples.push(id),
    },
    workflow: {
      providers: async () => main.providers,
      getSettings: async () => main.settings,
      setSettings: async (s: WorkflowSettings) => (main.settings = s),
    },
  } as unknown as LintelApi;
  const provide = { provide: LINTEL_API, useValue: api };
  const ws = runInInjectionContext(Injector.create({ providers: [provide] }), () => new Workspace());
  const injector = Injector.create({ providers: [provide, { provide: Workspace, useValue: ws }] });
  const steps = runInInjectionContext(injector, () => new FirstSteps());
  await ws.load();
  await steps.load();
  return { main, ws, steps };
}

it('app vazio: mostra os passos, abre o exemplo na ata e some quando o último fica pronto', async () => {
  vi.useFakeTimers();
  const { main, ws, steps } = await setup({ providers: [provider('claude', true, true)] });
  expect(steps.visible()).toBe(true);

  await steps.openExample();
  expect(main.projects.map((p) => p.name)).toEqual([EXAMPLE_PROJECT]);
  expect(main.examples).toEqual(['novo']);
  expect(ws.view()).toEqual({ kind: 'projeto', id: 'novo', stage: 'ata' });
  expect(steps.visible()).toBe(true);

  await steps.download();
  main.models = models('prontos', 1);
  await vi.advanceTimersByTimeAsync(600);
  vi.useRealTimers();
  expect(steps.visible()).toBe(false);
  expect(stored.size).toBe(1);
});

it('abrir o exemplo de novo reaproveita o projeto', async () => {
  const { main, steps } = await setup({ providers: [], projects: [project('p1', EXAMPLE_PROJECT)] });
  await steps.openExample();
  expect(main.projects).toHaveLength(1);
  expect(main.examples).toEqual(['p1']);
});

it('quem já tem tudo pronto nunca vê os passos', async () => {
  const { steps } = await setup({ providers: [provider('claude', true, true)], projects: [project('p1')], models: models('prontos', 1) });
  expect(steps.visible()).toBe(false);
  expect(steps.closed()).toBe(true);
});

it('dispensar vale para as próximas aberturas', async () => {
  const { steps } = await setup({ providers: [] });
  steps.dismiss();
  expect(steps.visible()).toBe(false);
  expect((await setup({ providers: [] })).steps.visible()).toBe(false);
});

it('conectou só o ChatGPT: ele vira o padrão, e a ata não cai no Claude', async () => {
  const { main, steps } = await setup({ providers: [provider('claude', false, false), provider('codex', true, false)] });
  expect(main.settings.defaultProvider).toBe('claude');
  main.providers = [provider('claude', false, false), provider('codex', true, true)];
  await steps.check();
  expect(steps.connected()?.id).toBe('codex');
  expect(main.settings.defaultProvider).toBe('codex');
});

it('o padrão que funciona não é trocado por outro', async () => {
  const { main } = await setup({ providers: [provider('codex', true, true), provider('claude', true, true)] });
  expect(main.settings.defaultProvider).toBe('claude');
});

it('mostra só os comandos que faltam, sem a chave de API', () => {
  expect(terminalSteps(provider('claude', false, false)).map((c) => c.label)).toEqual(['Instalar', 'Entrar']);
  expect(terminalSteps(provider('claude', true, false)).map((c) => c.label)).toEqual(['Entrar']);
});

it('sugere o provedor que já está instalado, até a pessoa escolher outro', () => {
  const list = [provider('claude', false, false), provider('codex', true, false)];
  expect(suggestedProvider(list, null)?.id).toBe('codex');
  expect(suggestedProvider(list, 'claude')?.id).toBe('claude');
});

it('escreve o tamanho em GB ou MB', () => {
  expect(downloadSize(891_000_000)).toBe('0,9 GB');
  expect(downloadSize(45_000_000)).toBe('45 MB');
});

it('o erro ao carregar os projetos continua na tela depois de conferir os primeiros passos', async () => {
  const { ws, steps } = await setup({ providers: [provider('claude', true, true)] });
  ws.error.set('disco preso'); // o que `ws.load()` deixa quando `projects.list` falha
  await steps.load();
  expect(ws.error()).toBe('disco preso');
});
